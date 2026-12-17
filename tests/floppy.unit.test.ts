import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mergeWatchHistory, markAsWatchedInFloppy } from '../src/lib/floppy';
import type { WatchedItem } from '../src/lib/types';

const postMock = vi.fn().mockResolvedValue({ data: {} });
vi.mock('axios', () => ({
    default: {
        create: vi.fn(() => ({ post: postMock, get: vi.fn() })),
    },
}));

vi.mock('../src/lib/database', () => ({
    addLog: vi.fn(),
}));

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

describe('markAsWatchedInFloppy', () => {
    const cfg = { enabled: true, url: 'http://floppy.local', apiKey: 'token' };

    beforeEach(() => {
        postMock.mockClear();
    });

    it('posts a completed consumption for a movie via tmdb id', async () => {
        const result = await markAsWatchedInFloppy(
            { title: 'The Matrix', mediaType: 'movie', tmdbId: 603 },
            cfg
        );
        expect(result.success).toBe(true);
        expect(postMock).toHaveBeenCalledWith('/media/movie', {
            source: 'tmdb',
            media_id: '603',
            status: 3,
        });
    });

    it('uses the tv media type for series and falls back to tvdb id', async () => {
        const result = await markAsWatchedInFloppy(
            { title: 'Breaking Bad', mediaType: 'series', tvdbId: 1396 },
            cfg
        );
        expect(result.success).toBe(true);
        expect(postMock).toHaveBeenCalledWith('/media/tv', {
            source: 'tvdb',
            media_id: '1396',
            status: 3,
        });
    });

    it('fails gracefully when Floppy is not configured', async () => {
        const result = await markAsWatchedInFloppy(
            { title: 'The Matrix', mediaType: 'movie', tmdbId: 603 },
            { enabled: false, url: '', apiKey: '' }
        );
        expect(result.success).toBe(false);
        expect(postMock).not.toHaveBeenCalled();
    });

    it('fails gracefully when no provider id is available', async () => {
        const result = await markAsWatchedInFloppy(
            { title: 'Unknown Title', mediaType: 'movie' },
            cfg
        );
        expect(result.success).toBe(false);
        expect(postMock).not.toHaveBeenCalled();
    });
});
