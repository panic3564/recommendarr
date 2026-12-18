import axios from 'axios';
import { getConfig } from './config';
import { addLog } from './database';
import { getGenreIdsForFilters, mapGenreIds } from './genres';
import type { Recommendation, WatchedItem } from './types';

export { GENRE_MAP } from './genres';

// ============================================
// TMDb Service
// ============================================

let missingKeyWarned = false;

function getTmdbClient() {
    const config = getConfig();
    if (!config.tmdb.apiKey && !missingKeyWarned) {
        missingKeyWarned = true;
        addLog({ level: 'WARN', message: 'TMDB_API_KEY is not configured — TMDb requests will fail until a key is set in Settings', source: 'tmdb' });
    }
    return axios.create({
        baseURL: config.tmdb.baseUrl,
        params: { api_key: config.tmdb.apiKey },
    });
}

interface TmdbResult {
    id: number;
    title?: string;
    name?: string;
    release_date?: string;
    first_air_date?: string;
    overview: string;
    poster_path?: string;
    genre_ids?: number[];
    original_language?: string;
    vote_average: number;
}

interface TmdbCredits {
    crew?: Array<{
        id: number;
        job?: string;
        name: string;
    }>;
}

function getResultYear(result: TmdbResult): number | undefined {
    const date = result.release_date || result.first_air_date;
    if (!date) return undefined;
    const year = Number(date.substring(0, 4));
    return Number.isNaN(year) ? undefined : year;
}

export async function searchTmdb(
    title: string,
    type: 'movie' | 'tv',
    year?: number
): Promise<TmdbResult | null> {
    try {
        const client = getTmdbClient();
        const params: Record<string, string | number> = { query: title };
        if (year) {
            params[type === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = year;
        }

        let res = await client.get(`/search/${type}`, { params });
        let results: TmdbResult[] = res.data.results || [];

        if (results.length === 0 && year) {
            res = await client.get(`/search/${type}`, { params: { query: title } });
            results = res.data.results || [];
        }

        if (year) {
            return results.find((result) => getResultYear(result) === year) || null;
        }
        return results[0] || null;
    } catch (err) {
        addLog({ level: 'ERROR', message: `TMDb search failed for "${title}": ${(err as Error).message}`, source: 'tmdb' });
        return null;
    }
}

export async function getTmdbRecommendations(
    tmdbId: number,
    type: 'movie' | 'tv'
): Promise<TmdbResult[]> {
    try {
        const res = await getTmdbClient().get(`/${type}/${tmdbId}/recommendations`);
        return res.data.results || [];
    } catch (err) {
        addLog({ level: 'ERROR', message: `TMDb recommendations failed for ${type}/${tmdbId}: ${(err as Error).message}`, source: 'tmdb' });
        return [];
    }
}

export async function getTmdbSimilar(
    tmdbId: number,
    type: 'movie' | 'tv'
): Promise<TmdbResult[]> {
    try {
        const res = await getTmdbClient().get(`/${type}/${tmdbId}/similar`);
        return res.data.results || [];
    } catch (err) {
        addLog({ level: 'ERROR', message: `TMDb similar failed for ${type}/${tmdbId}: ${(err as Error).message}`, source: 'tmdb' });
        return [];
    }
}

export async function getTmdbExternalIds(tmdbId: number, type: 'movie' | 'tv'): Promise<{ tvdb_id?: number; imdb_id?: string }> {
    try {
        const res = await getTmdbClient().get(`/${type}/${tmdbId}/external_ids`);
        return {
            tvdb_id: res.data.tvdb_id || undefined,
            imdb_id: res.data.imdb_id || undefined,
        };
    } catch {
        return {};
    }
}

export async function getTmdbWatchProviderIds(
    tmdbId: number,
    type: 'movie' | 'tv',
    region: string
): Promise<Set<number> | null> {
    try {
        const res = await getTmdbClient().get(`/${type}/${tmdbId}/watch/providers`);
        const providers = res.data.results?.[region]?.flatrate || [];
        return new Set(providers.map((provider: { id: number }) => provider.id));
    } catch (err) {
        addLog({
            level: 'WARN',
            message: `TMDb watch-provider lookup failed for ${type}/${tmdbId}: ${(err as Error).message}`,
            source: 'tmdb',
        });
        return null;
    }
}

export async function getMediaTrailer(tmdbId: number, type: 'movie' | 'tv' | 'series'): Promise<string | null> {
    try {
        const tmdbType = type === 'series' ? 'tv' : type;
        const res = await getTmdbClient().get(`/${tmdbType}/${tmdbId}/videos`);
        const videos: { key: string; site: string; type: string }[] = res.data.results || [];
        const trailer = videos.find(v => v.site === 'YouTube' && v.type === 'Trailer');
        return trailer ? trailer.key : null;
    } catch {
        addLog({ level: 'DEBUG', message: `No trailer found for ${type} ${tmdbId}`, source: 'tmdb' });
        return null;
    }
}

export function tmdbResultToRecommendation(
    result: TmdbResult,
    type: 'movie' | 'series',
    source: 'tmdb' | 'ai',
    basedOn?: string
): Recommendation {
    const year = result.release_date
        ? parseInt(result.release_date.substring(0, 4))
        : result.first_air_date
            ? parseInt(result.first_air_date.substring(0, 4))
            : undefined;

    return {
        title: result.title || result.name || 'Unknown',
        year,
        language: result.original_language,
        mediaType: type,
        tmdbId: result.id,
        overview: result.overview,
        posterUrl: result.poster_path
            ? `https://image.tmdb.org/t/p/w500${result.poster_path}`
            : undefined,
        genres: mapGenreIds(result.genre_ids, type),
        voteAverage: result.vote_average,
        source,
        basedOn,
        status: 'pending',
    };
}

export async function getRecommendationsForItem(
    item: WatchedItem,
    maxPerItem = 5
): Promise<Recommendation[]> {
    const recommendations: Recommendation[] = [];
    const type = item.mediaType === 'movie' ? 'movie' : 'tv';

    let tmdbId = item.tmdbId;

    // If we don't have a TMDb ID, search for it
    if (!tmdbId) {
        const result = await searchTmdb(item.title, type, item.year);
        if (result) {
            tmdbId = result.id;
        } else {
            throw new Error(`TMDB could not find any matches for "${item.title}" (${type})`);
        }
    }

    // Get both recommendations and similar
    const [recs, similar] = await Promise.all([
        getTmdbRecommendations(tmdbId, type),
        getTmdbSimilar(tmdbId, type),
    ]);

    // Merge and deduplicate
    const seen = new Set<number>();
    const all = [...recs, ...similar];

    for (const result of all) {
        if (recommendations.length >= maxPerItem) break;
        if (seen.has(result.id)) continue;
        seen.add(result.id);
        recommendations.push(
            tmdbResultToRecommendation(result, item.mediaType, 'tmdb', item.title)
        );
    }

    addLog({
        level: 'INFO',
        message: `Found ${recommendations.length} TMDb recommendations for "${item.title}"`,
        source: 'tmdb',
    });

    return recommendations;
}

export interface DiscoverFilters {
    genres?: string[];
    language?: string;
    preferredLanguages?: string[];
    yearMin?: number;
    yearMax?: number;
    mediaType?: 'movie' | 'series' | 'all';
    minRating?: number;
    providers?: number[];
}

export async function discoverByFilters(
    filters: DiscoverFilters,
    maxResults = 20
): Promise<Recommendation[]> {
    const recommendations: Recommendation[] = [];
    const seen = new Set<string>();
    const types: Array<'movie' | 'tv'> = [];

    if (!filters.mediaType || filters.mediaType === 'all') {
        types.push('movie', 'tv');
    } else if (filters.mediaType === 'movie') {
        types.push('movie');
    } else {
        types.push('tv');
    }

    const requestedGenres = filters.genres || [];
    const languageTargets = filters.language && filters.language !== 'all'
        ? [filters.language.toLowerCase()]
        : (filters.preferredLanguages || [])
            .map((language) => language.toLowerCase())
            .filter(Boolean)
            .slice(0, 3);
    const requestLanguages = languageTargets.length > 0 ? languageTargets : [null];
    const resultsPerRequest = Math.max(1, Math.ceil(maxResults / (types.length * requestLanguages.length)));

    for (const type of types) {
        const genreIds = getGenreIdsForFilters(requestedGenres, type);
        if (requestedGenres.length > 0 && genreIds.length === 0) continue;

        for (const languageTarget of requestLanguages) {
        try {
            // Use a random page 1-3 to get some variety across different engine runs
            const randomPage = Math.floor(Math.random() * 3) + 1;
            const params: Record<string, string | number> = {
                sort_by: 'popularity.desc',
                page: randomPage,
            };

            if (filters.minRating && filters.minRating > 0) {
                params['vote_average.gte'] = filters.minRating;
            }

            if (filters.providers && filters.providers.length > 0) {
                params.with_watch_providers = filters.providers.join('|');
                params.with_watch_monetization_types = 'flatrate';
                // TMDb requires a region when filtering by providers
                params.watch_region = getConfig().tmdb.watchRegion;
            }

            if (genreIds.length > 0) {
                params.with_genres = genreIds.join('|');
            }

            if (languageTarget) {
                params.with_original_language = languageTarget;
            }

            if (type === 'movie') {
                if (filters.yearMin) params['primary_release_date.gte'] = `${filters.yearMin}-01-01`;
                if (filters.yearMax) params['primary_release_date.lte'] = `${filters.yearMax}-12-31`;
            } else {
                if (filters.yearMin) params['first_air_date.gte'] = `${filters.yearMin}-01-01`;
                if (filters.yearMax) params['first_air_date.lte'] = `${filters.yearMax}-12-31`;
            }

            const res = await getTmdbClient().get(`/discover/${type}`, { params });
            const results: TmdbResult[] = res.data.results || [];
            const mediaType = type === 'movie' ? 'movie' : 'series';

            for (const result of results.slice(0, resultsPerRequest)) {
                const key = `${mediaType}:${result.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                recommendations.push(
                    tmdbResultToRecommendation(result, mediaType as 'movie' | 'series', 'tmdb', 'filter-discovery')
                );
            }

            addLog({
                level: 'INFO',
                message: `🔍 TMDb discover (${type}) found ${results.length} results with filters: genres=[${filters.genres?.join(', ') || 'any'}], years=${filters.yearMin || 'any'}-${filters.yearMax || 'any'}, language=${languageTarget || 'any'}`,
                source: 'tmdb',
            });
        } catch (err) {
            addLog({ level: 'ERROR', message: `TMDb discover (${type}) failed: ${(err as Error).message}`, source: 'tmdb' });
        }
        }
    }

    return recommendations;
}

// ============================================
// Advanced Discovery: Credits & Keywords
// ============================================

export async function getTmdbCredits(tmdbId: number, type: 'movie' | 'tv'): Promise<TmdbCredits | null> {
    try {
        const res = await getTmdbClient().get(`/${type}/${tmdbId}/credits`);
        return res.data;
    } catch {
        return null;
    }
}

export async function searchTmdbKeyword(query: string): Promise<number | null> {
    try {
        const res = await getTmdbClient().get('/search/keyword', { params: { query, page: 1 } });
        if (res.data.results && res.data.results.length > 0) {
            return res.data.results[0].id;
        }
        return null;
    } catch {
        return null;
    }
}

export async function discoverByKeywords(
    keywordIds: number[],
    type: 'movie' | 'series',
    maxResults = 5,
    languages: string[] = []
): Promise<Recommendation[]> {
    if (keywordIds.length === 0) return [];
    const t = type === 'movie' ? 'movie' : 'tv';
    const recommendations: Recommendation[] = [];
    const seen = new Set<number>();
    const languageTargets = languages.length > 0 ? languages.slice(0, 3) : [null];
    const resultsPerRequest = Math.max(1, Math.ceil(maxResults / languageTargets.length));

    for (const language of languageTargets) {
        try {
            const params: Record<string, string | number> = {
                sort_by: 'popularity.desc',
                'vote_average.gte': 6.0, // lower threshold since keywords are very specific
                'vote_count.gte': 50,
                with_keywords: keywordIds.join('|'), // OR logic
                page: 1,
            };
            if (language) {
                params.with_original_language = language;
            }

            const res = await getTmdbClient().get(`/discover/${t}`, { params });
            for (const result of (res.data.results || []).slice(0, resultsPerRequest) as TmdbResult[]) {
                if (seen.has(result.id)) continue;
                seen.add(result.id);
                recommendations.push(tmdbResultToRecommendation(result, type, 'tmdb', 'Dynamic Keyword Search'));
            }
        } catch (err) {
            addLog({ level: 'ERROR', message: `TMDb keyword discover failed: ${(err as Error).message}`, source: 'tmdb' });
        }
    }

    return recommendations;
}

export async function discoverByCrew(
    crewId: number,
    type: 'movie' | 'series',
    crewName: string,
    maxResults = 5,
    languages: string[] = []
): Promise<Recommendation[]> {
    const t = type === 'movie' ? 'movie' : 'tv';
    const recommendations: Recommendation[] = [];
    const seen = new Set<number>();
    const languageTargets = languages.length > 0 ? languages.slice(0, 3) : [null];
    const resultsPerRequest = Math.max(1, Math.ceil(maxResults / languageTargets.length));

    for (const language of languageTargets) {
        try {
            const params: Record<string, string | number> = {
                sort_by: 'vote_average.desc',
                'vote_count.gte': 50,
                with_crew: crewId,
                page: 1,
            };
            if (language) {
                params.with_original_language = language;
            }

            const res = await getTmdbClient().get(`/discover/${t}`, { params });
            for (const result of (res.data.results || []).slice(0, resultsPerRequest) as TmdbResult[]) {
                if (seen.has(result.id)) continue;
                seen.add(result.id);
                recommendations.push(tmdbResultToRecommendation(result, type, 'tmdb', `Creator: ${crewName}`));
            }
        } catch (err) {
            addLog({ level: 'ERROR', message: `TMDb crew discover failed: ${(err as Error).message}`, source: 'tmdb' });
        }
    }

    return recommendations;
}
