import { describe, expect, it } from 'vitest';
import { parseAppDate } from '../src/components/app/utils';

describe('parseAppDate', () => {
    it('interprets SQLite timestamps as UTC rather than local time', () => {
        expect(parseAppDate('2024-01-02 03:04:05').toISOString()).toBe('2024-01-02T03:04:05.000Z');
    });

    it('preserves explicit ISO timestamps', () => {
        expect(parseAppDate('2024-01-02T03:04:05.000Z').toISOString()).toBe('2024-01-02T03:04:05.000Z');
        expect(parseAppDate('2024-01-02T03:04:05+02:00').toISOString()).toBe('2024-01-02T01:04:05.000Z');
    });
});
