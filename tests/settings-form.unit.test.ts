import { describe, expect, it } from 'vitest';
import {
    DEFAULT_SETTINGS_FORM,
    getChangedSettings,
    settingsFormFromResponse,
} from '../src/components/app/models';

describe('settings form payloads', () => {
    it('uses effective server values ahead of redacted raw settings', () => {
        const form = settingsFormFromResponse({
            raw: {
                media_server_url: 'http://saved-server',
                cron_schedule: '0 1 * * *',
                tmdb_api_key: '',
                unknown_key: 'ignored',
            },
            form: {
                media_server_url: 'http://environment-server',
                watch_history_limit: '75',
            },
        });

        expect(form.media_server_url).toBe('http://environment-server');
        expect(form.cron_schedule).toBe('0 1 * * *');
        expect(form.watch_history_limit).toBe('75');
        expect(form.tmdb_api_key).toBe('');
        expect(form).not.toHaveProperty('unknown_key');
    });

    it('returns only fields changed from the effective initial form', () => {
        const initial = {
            ...DEFAULT_SETTINGS_FORM,
            media_server_url: 'http://environment-server',
            watch_history_limit: '75',
        };
        const edited = {
            ...initial,
            media_server_url: 'http://new-server',
            auto_add: 'true',
        };

        expect(getChangedSettings(edited, initial)).toEqual({
            media_server_url: 'http://new-server',
            auto_add: 'true',
        });
        expect(getChangedSettings(initial, initial)).toEqual({});
    });
});
