import axios, { AxiosInstance } from 'axios';
import { getConfig, type AppConfig } from './config';
import { addLog } from './database';

// ============================================
// Seerr (Jellyseerr/Overseerr) Service — Request Media
// ============================================

function getClient(override?: AppConfig['seerr']): AxiosInstance {
    const config = getConfig();
    const seerr = override || config.seerr;
    return axios.create({
        baseURL: seerr.url,
        headers: {
            'X-Api-Key': seerr.apiKey,
            'Content-Type': 'application/json',
        },
    });
}

export function isSeerrConfigured(override?: AppConfig['seerr']): boolean {
    const config = getConfig();
    const seerr = override || config.seerr;
    return Boolean(seerr.url && seerr.apiKey);
}

export async function testSeerrConnection(override?: AppConfig['seerr']): Promise<boolean> {
    try {
        const client = getClient(override);
        const res = await client.get('/api/v1/status');
        addLog({ level: 'INFO', message: `Connected to Seerr v${res.data.version}`, source: 'seerr' });
        return true;
    } catch (err) {
        addLog({ level: 'ERROR', message: `Failed to connect to Seerr: ${(err as Error).message}`, source: 'seerr' });
        return false;
    }
}

export async function getSeerrVersion(override?: AppConfig['seerr']): Promise<string | null> {
    try {
        const client = getClient(override);
        const res = await client.get('/api/v1/status');
        return res.data.version || null;
    } catch {
        return null;
    }
}

interface SeerrRequestMedia {
    mediaType?: string;
    tmdbId?: number;
}

export type SeerrMediaType = 'movie' | 'tv';

export function getSeerrRequestKey(mediaType: SeerrMediaType, tmdbId: number): string {
    return `${mediaType}:${tmdbId}`;
}

export async function getAllSeerrRequestedKeys(override?: AppConfig['seerr']): Promise<Set<string>> {
    const keys = new Set<string>();
    const client = getClient(override);
    const take = 100;
    let skip = 0;
    const maxPages = 50;

    for (let page = 0; page < maxPages; page++) {
        const res = await client.get('/api/v1/request', { params: { take, skip } });
        const results = (res.data?.results || []) as Array<{ media?: SeerrRequestMedia }>;
        for (const request of results) {
            const media = request.media;
            if (media?.tmdbId && (media.mediaType === 'movie' || media.mediaType === 'tv')) {
                keys.add(getSeerrRequestKey(media.mediaType, media.tmdbId));
            }
        }
        if (results.length < take) break;
        skip += take;
    }

    return keys;
}

async function postRequest(payload: Record<string, unknown>): Promise<{ success: boolean; message: string }> {
    try {
        const client = getClient();
        await client.post('/api/v1/request', payload);
        const title = String(payload.title || `tmdb:${payload.mediaId}`);
        addLog({
            level: 'INFO',
            message: `Requested "${title}" (${payload.mediaType} tmdb:${payload.mediaId}) via Seerr`,
            source: 'seerr',
        });
        return { success: true, message: `Requested "${title}" via Seerr` };
    } catch (err) {
        const axiosErr = err as { response?: { status?: number; data?: { message?: string } }; message?: string };
        const apiMessage = axiosErr.response?.data?.message || axiosErr.message || 'Unknown error';
        if (axiosErr.response?.status === 409 || /already/i.test(apiMessage)) {
            addLog({ level: 'INFO', message: `tmdb:${payload.mediaId} already requested in Seerr`, source: 'seerr' });
            return { success: true, message: 'Already requested in Seerr' };
        }
        const msg = `Failed to request tmdb:${payload.mediaId} via Seerr: ${apiMessage}`;
        addLog({ level: 'ERROR', message: msg, source: 'seerr' });
        return { success: false, message: msg };
    }
}

export async function requestMovieOnSeerr(tmdbId: number, title?: string): Promise<{ success: boolean; message: string }> {
    return postRequest({ mediaType: 'movie', mediaId: tmdbId, title });
}

export async function requestSeriesOnSeerr(tmdbId: number, title?: string): Promise<{ success: boolean; message: string }> {
    return postRequest({ mediaType: 'tv', mediaId: tmdbId, seasons: 'all', title });
}
