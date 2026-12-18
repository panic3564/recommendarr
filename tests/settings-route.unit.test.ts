import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, PUT } from '../src/app/api/settings/route';

const mocks = vi.hoisted(() => ({
    getConfig: vi.fn(),
    getAllSavedSettings: vi.fn(),
    isSetupComplete: vi.fn(),
    saveSettings: vi.fn(),
    getSchedulerSnapshot: vi.fn(),
    syncRecommendationScheduler: vi.fn(),
    validateCron: vi.fn(),
}));

vi.mock('@/lib/config', () => ({
    getConfig: mocks.getConfig,
    getAllSavedSettings: mocks.getAllSavedSettings,
    isSetupComplete: mocks.isSetupComplete,
    saveSettings: mocks.saveSettings,
}));

vi.mock('@/lib/scheduler', () => ({
    getSchedulerSnapshot: mocks.getSchedulerSnapshot,
    syncRecommendationScheduler: mocks.syncRecommendationScheduler,
}));

vi.mock('node-cron', () => ({
    default: {
        validate: mocks.validateCron,
    },
}));

const config = {
    mediaServer: { type: 'plex', url: 'http://plex', apiKey: 'plex-secret', userId: '', plexToken: '' },
    floppy: { enabled: false, url: '', apiKey: '' },
    watchHistory: { precedence: 'media_server' },
    sonarr: { url: '', apiKey: '', qualityProfileId: 1, rootFolder: '/tv', tag: '' },
    radarr: { url: '', apiKey: '', qualityProfileId: 1, rootFolder: '/movies', tag: '' },
    seerr: { url: '', apiKey: '' },
    ai: { enabled: false, providerUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o' },
    tmdb: { apiKey: 'tmdb-secret', baseUrl: 'https://api.themoviedb.org/3', watchRegion: 'US' },
    scheduler: { enabled: true, cronSchedule: '0 0,8,16 * * *', autoAdd: false },
    app: { maxRecommendationsPerRun: 20, watchHistoryLimit: 50 },
    notifications: {
        discordEnabled: false,
        discordWebhookUrl: '',
        telegramEnabled: false,
        telegramBotToken: '',
        telegramChatId: '',
        notifyOnRunComplete: true,
        notifyOnNewRecommendations: true,
        notifyOnErrors: true,
    },
};

const envKeys = [
    'SONARR_QUALITY_PROFILE_ID',
    'SONARR_ROOT_FOLDER',
    'RADARR_QUALITY_PROFILE_ID',
    'RADARR_ROOT_FOLDER',
] as const;
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

function putRequest(settings: Record<string, string>) {
    return new NextRequest('http://localhost/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
    });
}

describe('settings API', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        for (const key of envKeys) delete process.env[key];
        mocks.getConfig.mockReturnValue(structuredClone(config));
        mocks.getAllSavedSettings.mockReturnValue({});
        mocks.isSetupComplete.mockReturnValue(true);
        mocks.getSchedulerSnapshot.mockReturnValue({ nextRun: null, active: false });
        mocks.validateCron.mockReturnValue(true);
    });

    afterEach(() => {
        for (const key of envKeys) {
            const value = originalEnv[key];
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });

    it('leaves built-in Arr fallbacks blank so discovery can fill them', async () => {
        const response = await GET();
        const body = await response.json();

        expect(body.form.sonarr_quality_profile_id).toBe('');
        expect(body.form.sonarr_root_folder).toBe('');
        expect(body.form.radarr_quality_profile_id).toBe('');
        expect(body.form.radarr_root_folder).toBe('');
    });

    it('shows explicit environment and saved Arr values without exposing secrets', async () => {
        process.env.SONARR_ROOT_FOLDER = '/env-tv';
        const effectiveConfig = structuredClone(config);
        effectiveConfig.sonarr.rootFolder = '/env-tv';
        effectiveConfig.radarr.qualityProfileId = 7;
        mocks.getConfig.mockReturnValue(effectiveConfig);
        mocks.getAllSavedSettings.mockReturnValue({
            radarr_quality_profile_id: '7',
            tmdb_api_key: 'tmdb-secret',
        });

        const response = await GET();
        const body = await response.json();

        expect(body.form.sonarr_root_folder).toBe('/env-tv');
        expect(body.form.radarr_quality_profile_id).toBe('7');
        expect(body.form.tmdb_api_key).toBe('');
        expect(body.raw.tmdb_api_key).toBe('');
        expect(body.config.tmdb.hasApiKey).toBe(true);
        expect(JSON.stringify(body)).not.toContain('tmdb-secret');
        expect(JSON.stringify(body)).not.toContain('plex-secret');
    });

    it('rejects unknown settings and saves only dirty non-secret fields', async () => {
        const unknownResponse = await PUT(putRequest({ unexpected: 'value' }));
        expect(unknownResponse.status).toBe(400);
        expect(mocks.saveSettings).not.toHaveBeenCalled();

        const response = await PUT(putRequest({ auto_add: 'true', tmdb_api_key: '' }));
        expect(response.status).toBe(200);
        expect(mocks.saveSettings).toHaveBeenCalledWith({ auto_add: 'true' });
        expect(mocks.syncRecommendationScheduler).toHaveBeenCalledOnce();
    });

    it('validates the effective cron schedule for a partial update', async () => {
        mocks.validateCron.mockReturnValue(false);

        const response = await PUT(putRequest({ auto_add: 'true' }));

        expect(response.status).toBe(400);
        expect(mocks.validateCron).toHaveBeenCalledWith(config.scheduler.cronSchedule);
        expect(mocks.saveSettings).not.toHaveBeenCalled();
    });
});
