import { describe, expect, it } from 'vitest';
import {
    genreMatches,
    getGenreIdsForFilters,
    mapGenreIds,
} from '../src/lib/genres';

describe('media-specific genres', () => {
    it('maps the same numeric ID using the correct movie or TV genre map', () => {
        expect(mapGenreIds([28], 'movie')).toEqual(['Action']);
        expect(mapGenreIds([28], 'series')).toEqual([]);
        expect(mapGenreIds([10759], 'series')).toEqual(['Action & Adventure']);
        expect(mapGenreIds([10759], 'movie')).toEqual([]);
    });

    it('maps compatible filter names to media-specific IDs', () => {
        expect(getGenreIdsForFilters(['Action'], 'movie')).toEqual([28]);
        expect(getGenreIdsForFilters(['Action'], 'series')).toEqual([10759]);
        expect(getGenreIdsForFilters(['Sci-Fi'], 'series')).toEqual([10765]);
        expect(getGenreIdsForFilters(['Not a genre'], 'movie')).toEqual([]);
    });

    it('matches equivalent genre names without making Action and Adventure interchangeable', () => {
        expect(genreMatches('Sci-Fi', 'Sci-Fi & Fantasy')).toBe(true);
        expect(genreMatches('Action', 'Action & Adventure')).toBe(true);
        expect(genreMatches('Action', 'Adventure')).toBe(false);
    });
});
