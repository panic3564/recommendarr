import { NextResponse } from 'next/server';
import { getLogs, clearLogs } from '@/lib/database';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const level = searchParams.get('level') || undefined;
        const limitParam = parseInt(searchParams.get('limit') || '100', 10);
        const offsetParam = parseInt(searchParams.get('offset') || '0', 10);
        const limit = Number.isNaN(limitParam) ? 100 : Math.max(1, limitParam);
        const offset = Number.isNaN(offsetParam) ? 0 : Math.max(0, offsetParam);

        const logs = getLogs(level, limit, offset);
        return NextResponse.json({ logs });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}

export async function DELETE() {
    try {
        clearLogs();
        return NextResponse.json({ success: true, message: 'Logs cleared' });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}
