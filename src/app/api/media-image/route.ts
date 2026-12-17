import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { getConfig } from '@/lib/config';

// GET /api/media-image?path=/library/metadata/123/thumb/456
// Server-side proxy for media server images so API tokens never reach the browser.
export async function GET(request: NextRequest) {
    const imagePath = request.nextUrl.searchParams.get('path') || '';

    // This proxy attaches the stored media-server token, so only allow
    // image endpoints (Plex thumbs / Jellyfin-Emby item images) — never
    // arbitrary API paths that could return non-image data.
    const isAllowedImagePath =
        imagePath.startsWith('/library/') || imagePath.startsWith('/Items/');
    if (!isAllowedImagePath || imagePath.includes('..')) {
        return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    const cfg = getConfig().mediaServer;
    if (!cfg.url) {
        return NextResponse.json({ error: 'Media server is not configured' }, { status: 400 });
    }

    const headers: Record<string, string> = {};
    if (cfg.type === 'plex') {
        headers['X-Plex-Token'] = cfg.plexToken || cfg.apiKey;
    } else {
        headers['Authorization'] = `MediaBrowser Token="${cfg.apiKey}"`;
    }

    try {
        const res = await axios.get(`${cfg.url}${imagePath}`, {
            headers,
            responseType: 'arraybuffer',
        });
        return new NextResponse(new Uint8Array(res.data), {
            status: 200,
            headers: {
                'Content-Type': res.headers['content-type'] || 'image/jpeg',
                'Cache-Control': 'public, max-age=86400',
            },
        });
    } catch {
        return NextResponse.json({ error: 'Image not found' }, { status: 404 });
    }
}
