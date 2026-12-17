import { describe, it, expect } from 'vitest';
import { mergeWatchHistory } from '../src/lib/floppy';
import type { WatchedItem } from '../src/lib/types';

const serverItem = (overrides: Partial<WatchedItem> = {}): WatchedItem => ({
    title: 'The Matrix',
    year: 1999,
    mediaType: 'movie',
    tmdbId: 603,
    playCount: 5,
    rating: 10,
    lastPlayedDate: '2026-01-01T00:00:00.000Z',
    ...overrides,
});

const floppyItem = (overrides: Partial<WatchedItem> = {}): WatchedItem => ({
    title: 'The Matrix',
    year: 1999,
    mediaType: 'movie',
    tmdbId: 603,
    playCount: 2,
    rating: 7,
    lastPlayedDate: '2026-02-01T00:00:00.000Z',
    ...overrides,
});

describe('mergeWatchHistory precedence', () => {
    it('media_server precedence keeps the server entry and only adds Floppy-only titles', () => {
        const floppyOnly = floppyItem({ title: 'Floppy Only Film', tmdbId: 999 });
        const merged = mergeWatchHistory([serverItem()], [floppyItem(), floppyOnly], 'media_server');

        expect(merged).toHaveLength(2);
        expect(merged[0]).toMatchObject({ playCount: 5, rating: 10, lastPlayedDate: '2026-01-01T00:00:00.000Z' });
        expect(merged[1].title).toBe('Floppy Only Film');
    });

    it('floppy precedence keeps the Floppy entry and only adds server-only titles', () => {
        const serverOnly = serverItem({ title: 'Server Only Film', tmdbId: 111 });
        const merged = mergeWatchHistory([serverItem(), serverOnly], [floppyItem()], 'floppy');

        expect(merged).toHaveLength(2);
        expect(merged[0]).toMatchObject({ playCount: 2, rating: 7, lastPlayedDate: '2026-02-01T00:00:00.000Z' });
        expect(merged[1].title).toBe('Server Only Film');
    });

    it('merge combines both entries — latest date, summed plays, highest rating', () => {
        const merged = mergeWatchHistory([serverItem()], [floppyItem()], 'merge');

        expect(merged).toHaveLength(1);
        expect(merged[0]).toMatchObject({
            playCount: 7,
            rating: 10,
            lastPlayedDate: '2026-02-01T00:00:00.000Z',
        });
    });

    it('matches by title when no provider IDs are available', () => {
        const server = serverItem({ tmdbId: undefined, title: 'Some Movie' });
        const floppy = floppyItem({ tmdbId: undefined, title: 'some movie' });
        const merged = mergeWatchHistory([server], [floppy], 'media_server');

        expect(merged).toHaveLength(1);
        expect(merged[0].playCount).toBe(5);
    });

    it('defaults to media_server precedence', () => {
        const merged = mergeWatchHistory([serverItem()], [floppyItem()]);
        expect(merged).toHaveLength(1);
        expect(merged[0].playCount).toBe(5);
    });
});
