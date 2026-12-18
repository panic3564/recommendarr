import { NextResponse } from 'next/server';
import { getRecommendations, getRecommendationById, updateRecommendationStatus, getRecommendationCounts } from '@/lib/database';
import { approveAndAdd } from '@/lib/engine';
import { getConfig } from '@/lib/config';
import { isFloppyConfigured, markAsWatchedInFloppy, type FloppyMarkResult } from '@/lib/floppy';
import type { FeedbackReason, Recommendation } from '@/lib/types';

// When a recommendation is marked "already watched", also mark the title as
// watched in Floppy (if configured) so the tracker stays in sync.
async function markAlreadyWatchedInFloppy(id: string): Promise<FloppyMarkResult | undefined> {
    const cfg = getConfig();
    if (!isFloppyConfigured(cfg.floppy)) return undefined;
    const rec = getRecommendationById(id);
    if (!rec) return undefined;
    return markAsWatchedInFloppy(rec, cfg.floppy);
}

function isRecommendationStatus(value: string): value is Recommendation['status'] {
    return ['pending', 'approved', 'rejected', 'added'].includes(value);
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const statusParam = searchParams.get('status');
        const limitParam = parseInt(searchParams.get('limit') || '50', 10);
        const offsetParam = parseInt(searchParams.get('offset') || '0', 10);
        // Guard against NaN/negative values — better-sqlite3 rejects NaN bindings with a 500
        const limit = Number.isNaN(limitParam) ? 50 : Math.max(1, limitParam);
        const offset = Number.isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);
        const countsOnly = searchParams.get('counts') === 'true';
        const requestedStatuses = statusParam
            ? statusParam.split(',').map((value) => value.trim())
            : undefined;
        if (requestedStatuses?.some((value) => !isRecommendationStatus(value))) {
            return NextResponse.json({ error: 'Invalid status filter' }, { status: 400 });
        }
        const statuses = requestedStatuses as Recommendation['status'][] | undefined;

        if (countsOnly) {
            const counts = getRecommendationCounts();
            return NextResponse.json(counts);
        }

        const recommendations = getRecommendations(statuses, limit, offset);
        const counts = getRecommendationCounts();
        return NextResponse.json({ recommendations, counts });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}

export async function PATCH(request: Request) {
    try {
        const body = await request.json();
        const { id, action } = body;

        if (!id || !action) {
            return NextResponse.json({ error: 'id and action required' }, { status: 400 });
        }
        if (!getRecommendationById(id)) {
            return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
        }

        if (action === 'approve') {
            const options = {
                qualityProfileId: body.qualityProfileId,
                rootFolderPath: body.rootFolderPath,
                searchForContent: body.searchForContent,
            };
            const result = await approveAndAdd(id, options);
            return NextResponse.json(result);
        } else if (action === 'reject') {
            const reason = body.feedbackReason as FeedbackReason | undefined;
            const updated = updateRecommendationStatus(id, 'rejected', {
                reason,
                notes: body.feedbackNotes as string | undefined,
            });
            if (!updated) {
                return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
            }
            const floppy = reason === 'already_watched' ? await markAlreadyWatchedInFloppy(id) : undefined;
            return NextResponse.json({ success: true, message: 'Recommendation rejected', floppy });
        } else if (action === 'already_watched') {
            const updated = updateRecommendationStatus(id, 'rejected', { reason: 'already_watched' });
            if (!updated) {
                return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
            }
            const floppy = await markAlreadyWatchedInFloppy(id);
            return NextResponse.json({
                success: true,
                message: floppy
                    ? (floppy.success ? 'Marked as already watched in Floppy' : `Marked as already watched (Floppy sync failed: ${floppy.message})`)
                    : 'Marked as already watched',
                floppy,
            });
        } else if (action === 'pending') {
            const updated = updateRecommendationStatus(id, 'pending');
            if (!updated) {
                return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
            }
            return NextResponse.json({ success: true, message: 'Recommendation reset to pending' });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}
