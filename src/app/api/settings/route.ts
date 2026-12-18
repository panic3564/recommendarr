import { NextRequest, NextResponse } from 'next/server';
import { getAllSavedSettings, saveSettings, isSetupComplete, getConfig } from '@/lib/config';
import { getSchedulerSnapshot, syncRecommendationScheduler } from '@/lib/scheduler';
import { SECRET_SETTINGS_KEYS, SETTINGS_KEYS } from '@/lib/settings-keys';
import cron from 'node-cron';

function buildForm(
    config: ReturnType<typeof getConfig>,
    savedSettings: Record<string, string>
): Record<string, string> {
    const hasExplicitValue = (key: string, envKey: string) =>
        Object.prototype.hasOwnProperty.call(savedSettings, key) || process.env[envKey] !== undefined;

    return {
        media_server_type: config.mediaServer.type,
        media_server_url: config.mediaServer.url,
        media_server_api_key: '',
        media_server_user_id: config.mediaServer.userId,
        floppy_enabled: String(config.floppy.enabled),
        floppy_url: config.floppy.url,
        floppy_api_key: '',
        watch_history_precedence: config.watchHistory.precedence,
        tmdb_api_key: '',
        sonarr_url: config.sonarr.url,
        sonarr_api_key: '',
        sonarr_quality_profile_id: hasExplicitValue('sonarr_quality_profile_id', 'SONARR_QUALITY_PROFILE_ID')
            ? String(config.sonarr.qualityProfileId)
            : '',
        sonarr_root_folder: hasExplicitValue('sonarr_root_folder', 'SONARR_ROOT_FOLDER')
            ? config.sonarr.rootFolder
            : '',
        sonarr_tag: config.sonarr.tag,
        radarr_url: config.radarr.url,
        radarr_api_key: '',
        radarr_quality_profile_id: hasExplicitValue('radarr_quality_profile_id', 'RADARR_QUALITY_PROFILE_ID')
            ? String(config.radarr.qualityProfileId)
            : '',
        radarr_root_folder: hasExplicitValue('radarr_root_folder', 'RADARR_ROOT_FOLDER')
            ? config.radarr.rootFolder
            : '',
        radarr_tag: config.radarr.tag,
        seerr_url: config.seerr.url,
        seerr_api_key: '',
        ai_enabled: String(config.ai.enabled),
        ai_provider_url: config.ai.providerUrl,
        ai_api_key: '',
        ai_model: config.ai.model,
        scheduler_enabled: String(config.scheduler.enabled),
        cron_schedule: config.scheduler.cronSchedule,
        auto_add: String(config.scheduler.autoAdd),
        max_recommendations: String(config.app.maxRecommendationsPerRun),
        watch_history_limit: String(config.app.watchHistoryLimit),
        discord_enabled: String(config.notifications.discordEnabled),
        discord_webhook_url: '',
        telegram_enabled: String(config.notifications.telegramEnabled),
        telegram_bot_token: '',
        telegram_chat_id: config.notifications.telegramChatId,
        notify_on_run_complete: String(config.notifications.notifyOnRunComplete),
        notify_on_new_recommendations: String(config.notifications.notifyOnNewRecommendations),
        notify_on_errors: String(config.notifications.notifyOnErrors),
    };
}

// GET /api/settings — returns current config and setup status
export async function GET() {
    try {
        const config = getConfig();
        const savedSettings = getAllSavedSettings();
        const setupComplete = isSetupComplete();
        const schedulerSnapshot = getSchedulerSnapshot();

        // Never send secret values to the browser — only whether they are set
        const redactedRaw: Record<string, string> = {};
        for (const [key, value] of Object.entries(savedSettings)) {
            redactedRaw[key] = SECRET_SETTINGS_KEYS.has(key) ? '' : value;
        }

        return NextResponse.json({
            setupComplete,
            config: {
                mediaServer: {
                    type: config.mediaServer.type,
                    url: config.mediaServer.url,
                    userId: config.mediaServer.userId,
                    apiKey: '',
                    hasApiKey: !!(config.mediaServer.apiKey || config.mediaServer.plexToken),
                },
                floppy: {
                    enabled: config.floppy.enabled,
                    url: config.floppy.url,
                    hasApiKey: !!config.floppy.apiKey,
                },
                watchHistory: {
                    precedence: config.watchHistory.precedence,
                },
                sonarr: {
                    url: config.sonarr.url,
                    apiKey: '',
                    hasApiKey: !!config.sonarr.apiKey,
                    qualityProfileId: config.sonarr.qualityProfileId,
                    rootFolder: config.sonarr.rootFolder,
                    tag: config.sonarr.tag,
                },
                radarr: {
                    url: config.radarr.url,
                    apiKey: '',
                    hasApiKey: !!config.radarr.apiKey,
                    qualityProfileId: config.radarr.qualityProfileId,
                    rootFolder: config.radarr.rootFolder,
                    tag: config.radarr.tag,
                },
                seerr: {
                    url: config.seerr.url,
                    apiKey: '',
                    hasApiKey: !!config.seerr.apiKey,
                    configured: !!(config.seerr.url && config.seerr.apiKey),
                },
                ai: {
                    enabled: config.ai.enabled,
                    providerUrl: config.ai.providerUrl,
                    apiKey: '',
                    hasApiKey: !!config.ai.apiKey,
                    model: config.ai.model,
                },
                tmdb: {
                    hasApiKey: !!config.tmdb.apiKey,
                },
                scheduler: {
                    enabled: config.scheduler.enabled,
                    cronSchedule: config.scheduler.cronSchedule,
                    autoAdd: config.scheduler.autoAdd,
                    nextRun: schedulerSnapshot.nextRun,
                    active: schedulerSnapshot.active,
                },
                notifications: {
                    discordEnabled: config.notifications.discordEnabled,
                    hasDiscordWebhook: !!config.notifications.discordWebhookUrl,
                    telegramEnabled: config.notifications.telegramEnabled,
                    hasTelegramBotToken: !!config.notifications.telegramBotToken,
                    hasTelegramChatId: !!config.notifications.telegramChatId,
                    telegramChatId: config.notifications.telegramChatId,
                    notifyOnRunComplete: config.notifications.notifyOnRunComplete,
                    notifyOnNewRecommendations: config.notifications.notifyOnNewRecommendations,
                    notifyOnErrors: config.notifications.notifyOnErrors,
                },
            },
            form: buildForm(config, savedSettings),
            raw: redactedRaw,
        });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}

// PUT /api/settings — save settings
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json();
        const { settings } = body;

        if (!settings || typeof settings !== 'object') {
            return NextResponse.json({ error: 'settings object required' }, { status: 400 });
        }

        const normalized: Record<string, string> = {};
        for (const [key, value] of Object.entries(settings)) {
            if (value !== undefined && value !== null) {
                normalized[key] = String(value);
            }
        }

        const unknownKeys = Object.keys(normalized).filter((key) => !SETTINGS_KEYS.has(key));
        if (unknownKeys.length > 0) {
            return NextResponse.json({ error: `Unknown settings: ${unknownKeys.join(', ')}` }, { status: 400 });
        }

        // The UI never receives secret values, so an empty secret means
        // "keep the existing one" rather than "clear it"
        for (const key of SECRET_SETTINGS_KEYS) {
            if (normalized[key] === '') {
                delete normalized[key];
            }
        }

        const currentConfig = getConfig();
        const schedulerEnabled = normalized.scheduler_enabled !== undefined
            ? normalized.scheduler_enabled === 'true'
            : currentConfig.scheduler.enabled;
        const cronSchedule = normalized.cron_schedule ?? currentConfig.scheduler.cronSchedule;
        if (schedulerEnabled && !cron.validate(cronSchedule)) {
            return NextResponse.json({ error: 'Invalid cron schedule' }, { status: 400 });
        }

        saveSettings(normalized);
        syncRecommendationScheduler();

        return NextResponse.json({ success: true, saved: Object.keys(normalized).length });
    } catch (err) {
        return NextResponse.json({ error: (err as Error).message }, { status: 500 });
    }
}
