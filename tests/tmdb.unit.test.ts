import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    discoverByFilters,
    getRecommendationsForItem,
    searchTmdb,
} from '../src/lib/tmdb';

const mocks = vi.hoisted(() => ({
    create: vi.fn(),
    get: vi.fn(),
}));

vi.mock('axios', () => ({
    default: {
        create: mocks.create,
    },
}));

vi.mock('../src/lib/config', () => ({
    getConfig: () => ({
        tmdb: {
            apiKey: 'test-key',
            baseUrl: 'https://tmdb.test/3',
            watchRegion: 'US',
        },
    }),
}));

vi.mock('../src/lib/database', () => ({
    addLog: vi.fn(),
}));

const result = (id: number, year: number, overrides: Record<string, unknown> = {}) => ({
    id,
    title: `Title ${id}`,
    release_date: `${year}-01-01`,
    overview: 'Overview',
    vote_average: 7,
    genre_ids: [28],
    original_language: 'en',
    ...overrides,
});

describe('TMDb regressions', () => {
    beforeEach(() => {
        mocks.create.mockReset();
        mocks.get.mockReset();
        mocks.create.mockReturnValue({ get: mocks.get });
    });

    it('merges recommendations and similar titles without duplicates truncating the limit', async () => {
        mocks.get.mockImplementation((url: string) => {
            if (url.includes('/recommendations')) {
                return Promise.resolve({ data: { results: [result(2, 2020), result(3, 2021)] } });
            }
            return Promise.resolve({
                data: { results: [result(2, 2020), result(4, 2022), result(5, 2023)] },
            });
        });

        const recommendations = await getRecommendationsForItem(
            { title: 'Seed', mediaType: 'movie', tmdbId: 1 },
            3
        );

        expect(recommendations.map((recommendation) => recommendation.tmdbId)).toEqual([2, 3, 4]);
    });

    it('uses the requested year and never falls back to a different release year', async () => {
        mocks.get.mockResolvedValue({
            data: { results: [result(1, 1999), result(2, 2010)] },
        });

        await expect(searchTmdb('Title', 'movie', 2010)).resolves.toMatchObject({ id: 2 });
        expect(mocks.get).toHaveBeenCalledWith('/search/movie', {
            params: { query: 'Title', primary_release_year: 2010 },
        });

        mocks.get.mockResolvedValue({ data: { results: [result(1, 1999)] } });
        await expect(searchTmdb('Title', 'movie', 2010)).resolves.toBeNull();
    });

    it('uses OR genre filters and does not inject a hidden rating or vote-count floor', async () => {
        mocks.get.mockResolvedValue({ data: { results: [result(2, 2020)] } });

        await discoverByFilters({ genres: ['Action', 'Comedy'], mediaType: 'movie' }, 5);

        const params = mocks.get.mock.calls[0][1].params;
        expect(params.with_genres).toBe('28|35');
        expect(params).not.toHaveProperty('vote_average.gte');
        expect(params).not.toHaveProperty('vote_count.gte');
    });

    it('uses TV genre IDs and flatrate provider filters for series discovery', async () => {
        mocks.get.mockResolvedValue({
            data: {
                results: [result(2, 2020, {
                    name: 'Series 2',
                    title: undefined,
                    release_date: undefined,
                    first_air_date: '2020-01-01',
                    genre_ids: [10759],
                })],
            },
        });

        const recommendations = await discoverByFilters({
            genres: ['Action'],
            mediaType: 'series',
            minRating: 6.5,
            providers: [8, 9],
        }, 5);

        const params = mocks.get.mock.calls[0][1].params;
        expect(params.with_genres).toBe('10759');
        expect(params.with_watch_providers).toBe('8|9');
        expect(params.with_watch_monetization_types).toBe('flatrate');
        expect(params.watch_region).toBe('US');
        expect(params['vote_average.gte']).toBe(6.5);
        expect(recommendations[0].genres).toEqual(['Action & Adventure']);
    });
});
