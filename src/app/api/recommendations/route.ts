import { NextResponse } from 'next/server';
import { getRecommendations, updateRecommendationStatus, getRecommendationCounts } from '@/lib/database';
import { approveAndAdd } from '@/lib/engine';
import type { FeedbackReason, Recommendation } from '@/lib/types';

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
        const statuses: Recommendation['status'][] | undefined = statusParam
            ? statusParam
                .split(',')
                .map((value) => value.trim())
                .filter(isRecommendationStatus)
            : undefined;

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

        if (action === 'approve') {
            const options = {
                qualityProfileId: body.qualityProfileId,
                rootFolderPath: body.rootFolderPath,
                searchForContent: body.searchForContent,
            };
            const result = await approveAndAdd(id, options);
            return NextResponse.json(result);
        } else if (action === 'reject') {
            updateRecommendationStatus(id, 'rejected', {
                reason: body.feedbackReason as FeedbackReason | undefined,
                notes: body.feedbackNotes as string | undefined,
            });
            return NextResponse.json({ success: true, message: 'Recommendation rejected' });
        } else if (action === 'already_watched') {
            updateRecommendationStatus(id, 'rejected', { reason: 'already_watched' });
            return NextResponse.json({ success: true, message: 'Marked as already watched' });
        } else if (action === 'pending') {
            updateRecommendationStatus(id, 'pending');
            return NextResponse.json({ success: true, message: 'Recommendation reset to pending' });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}
