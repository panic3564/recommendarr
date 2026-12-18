import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Recommendation } from '../src/lib/types';

let database: typeof import('../src/lib/database');
let tempDir: string;
const originalDatabasePath = process.env.DATABASE_PATH;

const recommendation = (mediaType: Recommendation['mediaType']): Recommendation => ({
    title: `Title ${mediaType}`,
    mediaType,
    tmdbId: 100,
    source: 'tmdb',
    status: 'pending',
});

describe('database regressions', () => {
    beforeEach(async () => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'recommendarr-test-'));
        process.env.DATABASE_PATH = path.join(tempDir, 'test.db');
        vi.resetModules();
        database = await import('../src/lib/database');
    });

    afterEach(() => {
        database.getDatabase().close();
        rmSync(tempDir, { recursive: true, force: true });
        if (originalDatabasePath === undefined) delete process.env.DATABASE_PATH;
        else process.env.DATABASE_PATH = originalDatabasePath;
        vi.resetModules();
    });

    it('namespaces duplicate TMDb IDs by media type', () => {
        const movie = database.addRecommendation(recommendation('movie'));
        const series = database.addRecommendation(recommendation('series'));
        const duplicateMovie = database.addRecommendation(recommendation('movie'));

        expect(series.id).not.toBe(movie.id);
        expect(duplicateMovie.id).toBe(movie.id);
        expect(database.getRecommendationCounts().total).toBe(2);
        expect(database.recommendationExists(100, 'movie')).toBe(true);
        expect(database.recommendationExists(100, 'series')).toBe(true);
    });

    it('returns the complete latest run even when it exceeds the normal log page size', () => {
        database.addLog({
            level: 'INFO',
            message: 'old run',
            source: 'engine',
            details: JSON.stringify({ event: 'run_start' }),
        });
        database.addLog({
            level: 'INFO',
            message: 'new run',
            source: 'engine',
            details: JSON.stringify({ event: 'run_start' }),
        });
        for (let index = 0; index < 300; index++) {
            database.addLog({ level: 'INFO', message: `entry ${index}`, source: 'engine' });
        }
        database.addLog({
            level: 'INFO',
            message: 'done',
            source: 'engine',
            details: JSON.stringify({ event: 'run_complete' }),
        });

        const logs = database.getLatestRunLogs();

        expect(logs).toHaveLength(302);
        expect(logs[0].message).toBe('new run');
        expect(logs.at(-1)?.message).toBe('done');
        expect(logs.some((log) => log.message === 'old run')).toBe(false);
    });

    it('bounds legacy log fallback when no run-start marker exists', () => {
        for (let index = 0; index < 300; index++) {
            database.addLog({ level: 'INFO', message: `legacy ${index}`, source: 'engine' });
        }

        const logs = database.getLatestRunLogs();

        expect(logs).toHaveLength(250);
        expect(logs[0].message).toBe('legacy 50');
        expect(logs.at(-1)?.message).toBe('legacy 299');
    });
});
