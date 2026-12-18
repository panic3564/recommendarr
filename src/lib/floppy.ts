import axios, { AxiosInstance } from 'axios';
import { addLog } from './database';
import type { FloppyConfig, WatchedItem, WatchHistoryPrecedence } from './types';

// ============================================
// Floppy Connector (optional secondary watch-history source)
// REST API: {url}/api/v1 — auth via Bearer / X-API-Key token
// ============================================

export function isFloppyConfigured(cfg?: FloppyConfig): boolean {
    return Boolean(cfg?.enabled && cfg.url && cfg.apiKey);
}

function createClient(cfg: FloppyConfig): AxiosInstance {
    const baseURL = cfg.url.replace(/\/+$/, '');
    return axios.create({
        baseURL: `${baseURL}/api/v1`,
        headers: {
            'Authorization': `Bearer ${cfg.apiKey}`,
            'X-API-Key': cfg.apiKey,
            'Accept': 'application/json',
        },
        timeout: 15000,
    });
}

export async function testFloppyConnection(cfg: FloppyConfig): Promise<boolean> {
    if (!isFloppyConfigured(cfg)) {
        addLog({ level: 'ERROR', message: 'Floppy is not configured (missing URL or API token)', source: 'floppy' });
        return false;
    }
    try {
        const client = createClient(cfg);
        const res = await client.get('/media', { params: { limit: 1 } });
        const name = res.data?.results?.[0]?.name;
        addLog({
            level: 'INFO',
            message: `Connected to Floppy (${cfg.url})${name ? ` — first tracked item: ${name}` : ''}`,
            source: 'floppy',
        });
        return true;
    } catch (err) {
        addLog({ level: 'ERROR', message: `Failed to connect to Floppy: ${(err as Error).message}`, source: 'floppy' });
        return false;
    }
}

// Floppy media statuses: 0 Planning, 1 In progress, 2 Paused, 3 Completed, 4 Dropped.
// Anything with actual watch progress (1/2/3) counts as watched for recommendations.
const WATCHED_STATUSES = [1, 2, 3];

interface FloppyMediaItem {
    media_type?: string;
    source?: string;
    media_id?: string | number;
    ids?: Record<string, string | number | undefined>;
    name?: string;
    title?: string;
    year?: number;
    image_url?: string;
    poster?: string;
    overview?: string;
    description?: string;
    genres?: string[];
    score?: number;
    status?: number | string;
    last_watched?: string;
    last_watched_at?: string;
    watched_at?: string;
    updated_at?: string;
    watch_count?: number;
    play_count?: number;
}

function toWatchedItem(item: FloppyMediaItem, fallbackType: 'movie' | 'series'): WatchedItem | null {
    const title = item.name || item.title;
    if (!title) return null;

    const ids = item.ids || {};
    const source = (item.source || '').toLowerCase();
    const mediaId = item.media_id !== undefined ? String(item.media_id) : '';

    let tmdbId = ids.tmdb !== undefined ? Number(ids.tmdb) : undefined;
    let tvdbId = ids.tvdb !== undefined ? Number(ids.tvdb) : undefined;
    let imdbId = ids.imdb ? String(ids.imdb) : undefined;

    if (!tmdbId && source === 'tmdb' && mediaId) tmdbId = parseInt(mediaId, 10);
    if (!tvdbId && source === 'tvdb' && mediaId) tvdbId = parseInt(mediaId, 10);
    if (!imdbId && source === 'imdb' && mediaId) imdbId = mediaId;

    let rating: number | undefined = typeof item.score === 'number' ? item.score : undefined;
    if (rating !== undefined && rating > 10) rating = rating / 10;

    const poster = item.image_url || item.poster;

    return {
        title,
        year: item.year,
        mediaType: item.media_type === 'tv' || item.media_type === 'anime' ? 'series' : fallbackType,
        tmdbId: tmdbId && !Number.isNaN(tmdbId) ? tmdbId : undefined,
        tvdbId: tvdbId && !Number.isNaN(tvdbId) ? tvdbId : undefined,
        imdbId,
        genres: Array.isArray(item.genres) ? item.genres : [],
        lastPlayedDate: item.last_watched || item.last_watched_at || item.watched_at || item.updated_at,
        playCount: item.watch_count ?? item.play_count,
        rating,
        overview: item.overview || item.description,
        posterUrl: poster && /^https?:\/\//.test(poster) ? poster : undefined,
    };
}

async function fetchMediaType(client: AxiosInstance, mediaType: 'movie' | 'tv', limit: number): Promise<WatchedItem[]> {
    const items: WatchedItem[] = [];
    let url: string | null = `/media/${mediaType}`;
    let params: Record<string, unknown> = { status: WATCHED_STATUSES, limit: Math.min(Math.max(limit, 1), 100) };

    while (url && items.length < limit) {
        const res: { data: unknown } = await client.get(url, { params });
        const data = res.data as Record<string, unknown> | FloppyMediaItem[];
        const results: FloppyMediaItem[] = Array.isArray(data) ? data : ((data?.results || []) as FloppyMediaItem[]);
        for (const raw of results) {
            if (items.length >= limit) break;
            const mapped = toWatchedItem(raw, mediaType === 'tv' ? 'series' : 'movie');
            if (mapped) items.push(mapped);
        }
        // DRF-style pagination: `next` is a full URL that already carries the query params
        const next: string | null = !Array.isArray(data) && typeof (data as Record<string, unknown>)?.next === 'string' && (data as Record<string, unknown>).next
            ? ((data as Record<string, unknown>).next as string)
            : null;
        if (next) {
            url = next;
            params = {};
        } else {
            url = null;
        }
    }

    return items;
}

export async function getFloppyWatchHistory(limit = 50, cfg: FloppyConfig): Promise<WatchedItem[]> {
    if (!isFloppyConfigured(cfg)) {
        throw new Error('Floppy is not configured — enable it and set URL + API token in Settings');
    }
    const client = createClient(cfg);
    const perType = Math.ceil(limit / 2);
    const [movies, series] = await Promise.all([
        fetchMediaType(client, 'movie', perType).catch((err) => {
            addLog({ level: 'WARN', message: `Floppy movie history failed: ${(err as Error).message}`, source: 'floppy' });
            return [] as WatchedItem[];
        }),
        fetchMediaType(client, 'tv', limit - perType).catch((err) => {
            addLog({ level: 'WARN', message: `Floppy series history failed: ${(err as Error).message}`, source: 'floppy' });
            return [] as WatchedItem[];
        }),
    ]);

    const items = [...movies, ...series].slice(0, limit);
    addLog({ level: 'INFO', message: `Fetched ${items.length} watched items from Floppy`, source: 'floppy' });
    return items;
}

// ============================================
// Mark a title as watched in Floppy
// ============================================

export interface FloppyMarkResult {
    success: boolean;
    message: string;
}

export async function markAsWatchedInFloppy(
    item: { title: string; mediaType: 'movie' | 'series'; tmdbId?: number; tvdbId?: number; imdbId?: string },
    cfg: FloppyConfig
): Promise<FloppyMarkResult> {
    if (!isFloppyConfigured(cfg)) {
        return { success: false, message: 'Floppy is not configured' };
    }

    const source = item.tmdbId ? 'tmdb' : item.tvdbId ? 'tvdb' : item.imdbId ? 'imdb' : null;
    const mediaId = item.tmdbId ?? item.tvdbId ?? item.imdbId;
    if (!source || mediaId === undefined || mediaId === null) {
        return { success: false, message: `No provider ID available for "${item.title}" — cannot mark in Floppy` };
    }

    const mediaType = item.mediaType === 'movie' ? 'movie' : 'tv';
    const client = createClient(cfg);

    try {
        // POST /media/{media_type} appends a consumption record; status 3 = Completed
        await client.post(`/media/${mediaType}`, {
            source,
            media_id: String(mediaId),
            status: 3,
        });
        const message = `Marked "${item.title}" as watched in Floppy (${source}:${mediaId})`;
        addLog({ level: 'INFO', message, source: 'floppy' });
        return { success: true, message };
    } catch (err) {
        const message = `Failed to mark "${item.title}" as watched in Floppy: ${(err as Error).message}`;
        addLog({ level: 'WARN', message, source: 'floppy' });
        return { success: false, message };
    }
}

// ============================================
// Merge media-server and Floppy watch history
// ============================================

function historyKey(item: WatchedItem): string {
    if (item.tmdbId) return `tmdb:${item.mediaType}:${item.tmdbId}`;
    if (item.tvdbId) return `tvdb:${item.mediaType}:${item.tvdbId}`;
    if (item.imdbId) return `imdb:${item.mediaType}:${item.imdbId}`;
    return `title:${item.mediaType}:${item.title.trim().toLowerCase()}`;
}

function mergeItem(base: WatchedItem, other: WatchedItem): WatchedItem {
    const lastPlayedDate =
        base.lastPlayedDate && other.lastPlayedDate
            ? (new Date(base.lastPlayedDate) >= new Date(other.lastPlayedDate) ? base.lastPlayedDate : other.lastPlayedDate)
            : base.lastPlayedDate || other.lastPlayedDate;
    const playCount =
        base.playCount !== undefined || other.playCount !== undefined
            ? (base.playCount || 0) + (other.playCount || 0)
            : undefined;
    const rating =
        base.rating !== undefined || other.rating !== undefined
            ? Math.max(base.rating || 0, other.rating || 0)
            : undefined;

    return {
        ...base,
        ...Object.fromEntries(Object.entries(other).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0))),
        title: base.title,
        mediaType: base.mediaType,
        year: base.year || other.year,
        lastPlayedDate,
        playCount,
        rating,
        genres: Array.from(new Set([...(base.genres || []), ...(other.genres || [])])),
        posterUrl: base.posterUrl || other.posterUrl,
        overview: base.overview || other.overview,
    };
}

export function mergeWatchHistory(
    mediaServerItems: WatchedItem[],
    floppyItems: WatchedItem[],
    precedence: WatchHistoryPrecedence = 'media_server'
): WatchedItem[] {
    const floppyByKey = new Map(floppyItems.map((item) => [historyKey(item), item]));
    const serverByKey = new Map(mediaServerItems.map((item) => [historyKey(item), item]));

    if (precedence === 'floppy') {
        // Floppy entries win on conflicts; the media server only adds titles Floppy doesn't have
        const merged = [...floppyItems];
        for (const item of mediaServerItems) {
            if (!floppyByKey.has(historyKey(item))) merged.push(item);
        }
        return merged;
    }

    if (precedence === 'merge') {
        const merged = mediaServerItems.map((item) => {
            const floppyItem = floppyByKey.get(historyKey(item));
            return floppyItem ? mergeItem(item, floppyItem) : item;
        });
        for (const item of floppyItems) {
            if (!serverByKey.has(historyKey(item))) merged.push(item);
        }
        return merged;
    }

    // 'media_server' — media server entries win; Floppy only adds titles the server doesn't have
    const merged = [...mediaServerItems];
    for (const item of floppyItems) {
        if (!serverByKey.has(historyKey(item))) merged.push(item);
    }
    return merged;
}
