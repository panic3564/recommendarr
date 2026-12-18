import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getAllSeerrRequestedKeys,
    getSeerrRequestKey,
    requestMovieOnSeerr,
    requestSeriesOnSeerr,
} from '../src/lib/seerr';

const mocks = vi.hoisted(() => ({
    create: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
}));

vi.mock('axios', () => ({
    default: {
        create: mocks.create,
    },
}));

vi.mock('../src/lib/config', () => ({
    getConfig: () => ({
        seerr: {
            url: 'http://seerr.test',
            apiKey: 'test-key',
        },
    }),
}));

vi.mock('../src/lib/database', () => ({
    addLog: vi.fn(),
}));

describe('Seerr request identity and idempotency', () => {
    beforeEach(() => {
        mocks.create.mockReset();
        mocks.get.mockReset();
        mocks.post.mockReset();
        mocks.create.mockReturnValue({ get: mocks.get, post: mocks.post });
    });

    it('namespaces identical TMDb IDs by media type', () => {
        expect(getSeerrRequestKey('movie', 100)).toBe('movie:100');
        expect(getSeerrRequestKey('tv', 100)).toBe('tv:100');
        expect(getSeerrRequestKey('movie', 100)).not.toBe(getSeerrRequestKey('tv', 100));
    });

    it('loads both movie and TV request keys from Seerr', async () => {
        mocks.get.mockResolvedValue({
            data: {
                results: [
                    { media: { mediaType: 'movie', tmdbId: 100 } },
                    { media: { mediaType: 'tv', tmdbId: 100 } },
                ],
            },
        });

        await expect(getAllSeerrRequestedKeys()).resolves.toEqual(
            new Set(['movie:100', 'tv:100'])
        );
    });

    it('treats an already-existing movie request as a successful idempotent result', async () => {
        mocks.post.mockRejectedValue({
            response: { status: 409, data: { message: 'Already requested' } },
            message: 'Request failed',
        });

        await expect(requestMovieOnSeerr(100, 'Movie')).resolves.toEqual({
            success: true,
            message: 'Already requested in Seerr',
        });
    });

    it('keeps other Seerr failures unsuccessful and sends all seasons for TV', async () => {
        mocks.post.mockRejectedValueOnce({
            response: { status: 500, data: { message: 'Unavailable' } },
            message: 'Request failed',
        });
        await expect(requestMovieOnSeerr(100)).resolves.toMatchObject({ success: false });

        mocks.post.mockResolvedValueOnce({ data: {} });
        await expect(requestSeriesOnSeerr(100, 'Series')).resolves.toMatchObject({ success: true });
        expect(mocks.post).toHaveBeenLastCalledWith('/api/v1/request', {
            mediaType: 'tv',
            mediaId: 100,
            seasons: 'all',
            title: 'Series',
        });
    });
});
