<div align="center">
  <img src="https://img.shields.io/badge/Next.js-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Docker-2CA5E0?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
</div>

<h1 align="center">Recommendarr</h1>

<p align="center">
  A self-hosted, AI-powered media recommendation engine that analyzes your watch history and automatically requests personalized movie and TV show recommendations through <b>Seerr</b> (Jellyseerr/Overseerr), which forwards them to <b>Radarr</b> and <b>Sonarr</b> — or adds them to Sonarr/Radarr directly when Seerr isn't configured.
</p>

## ✨ Features

- **Automated Discovery**: Analyzes your watch history from **Plex**, **Jellyfin** (v10.9+ / v12+), or **Emby**.
- **Dual Recommendation Engines**: Uses **TMDb** for related/similar content, filter-driven `/discover` search, dynamic keyword discovery, and creator (director) following — blended with **OpenAI**, **Ollama**, or any OpenAI-compatible LLM for deep, personalized AI recommendations grounded in a generated **Taste Profile**.
- **Learning Feedback Loop**: Every rejection (with a structured reason) and every add feeds a feedback profile that boosts/penalizes genres and media types, suppresses previously rejected titles, and learns a cutoff from `too_old` feedback.
- **Seerr Integration**: Approved recommendations are requested through Seerr (Jellyseerr/Overseerr), which routes them into Radarr and Sonarr using its own profiles and folders. Falls back to direct Sonarr/Radarr adds (with quality profile, root folder, search toggle, and an optional tag) when Seerr isn't configured.
- **Run Studio Filters**: Shape each manual run with genre, year range, language, media type, minimum rating, streaming-provider, and free-text "vibe" filters. Structured filters constrain TMDb discovery and the AI prompt, then are enforced again on every final candidate.
- **Automation**: Built-in cron scheduler with schedule presets and a next-run preview (enabled by default, three times daily, and gated on completed setup), plus optional **auto-add** that sends newly created recommendations straight to Seerr/Sonarr/Radarr without manual triage.
- **Notifications**: Run summaries and error alerts via **Discord** webhooks and/or **Telegram** bots, with per-event toggles. Early failures also reach the final notification step.
- **Guided Setup Wizard**: A discovery-first, 6-step onboarding UI that tests each connection and auto-fills users, quality profiles, and root folders, with a final review screen.
- **UI-Driven Configuration**: Settings are editable from the web UI and persisted in a lightweight SQLite database. Secrets are never sent to the browser — leave a secret field blank to keep the stored value.
- **Observability**: Dashboard with pipeline stats, last-run summary, approval rate and feedback signals; a full Logs page with level filtering and clearing.

## 🧠 How the Engine Works

Every run (manual from the Dashboard, or scheduled) follows the same pipeline:

1. **Library snapshot** — Fetches the full Radarr movie list, Sonarr series list, and existing Seerr requests so duplicates can be skipped cheaply.
2. **Watch history** — Pulls your most recently played items (configurable depth, default 50) from the configured media server, optionally merged with a **Floppy** tracker (precedence: media server wins, Floppy wins, or merge both). Plex results are sorted globally by recency before the limit is applied.
3. **Smart sampling** — Scores watched items by rating, play count, and recency (plus a small random jitter for variety), then picks the top 10 as seeds.
4. **TMDb baseline** — For each seed, fetches TMDb recommendations + similar titles. Searches use the watched title's release year when available, and duplicate results do not truncate the per-seed limit. If TMDb cannot match *any* seed title, the whole run fails loudly (check your TMDb API key and library metadata) instead of silently producing nothing.
5. **Filter-driven discovery** — Runs when explicit filters are set. TMDb `/discover` adds genre/year/language/rating/provider-filtered titles from a random page (1–3) for variety. Selected genres use OR logic, provider filters use flatrate availability in `WATCH_REGION`, and no hidden rating or vote-count floor is applied. Director "creator following" adds works by the directors of your top 2 watched movies (that have a known TMDb ID), and AI taste-profile keywords feed dynamic keyword discovery.
6. **AI blend (optional)** — Generates a Taste Profile from your history and asks the LLM for new titles, with active filters and a strict "do not recommend rejected titles" list included in the prompt. AI titles are re-resolved against TMDb by title and year when possible to fill in posters, genres, and ratings.
7. **Scoring, dedup & final filters** — All candidates are scored (TMDb rating, AI bonus, feedback-profile genre/type boosts and penalties, language preference, rejected-title suppression). IDs and watch-history keys are namespaced by media type. Candidates are skipped if already in Radarr/Sonarr, already requested in Seerr, already watched, or previously rejected. Genre, year, language, media type, minimum rating, and provider filters are then enforced on the final metadata; unknown required values and failed provider lookups do not pass those filters.
8. **Save & optional auto-add** — Eligible candidates are processed up to `MAX_RECOMMENDATIONS_PER_RUN` and new survivors are saved as `pending`. If auto-add is enabled, only newly created recommendations are requested via Seerr or added directly to Sonarr/Radarr and marked `added`; existing queue rows are not repeatedly added.

## 🖼 App Preview

<p align="center">
  <img src="docs/recommendarr_demo_v3_0_1.webp" alt="Recommendarr Demo" width="100%">
</p>

<details>
<summary><b>Click to view more screenshots</b></summary>

<br/>

**Dashboard Overview**
<img src="docs/dashboard.png" alt="Dashboard" width="100%">

**Smart AI Recommendations**
<img src="docs/recommendations.png" alt="Recommendations" width="100%">

**Library Tracking**
<img src="docs/library.png" alt="Library" width="100%">

**Connection Testing & Settings**
<img src="docs/settings.png" alt="Settings" width="100%">

**Real-time System Logs**
<img src="docs/logs.png" alt="Logs" width="100%">

</details>

### 📺 Supported Media Servers

Recommendarr supports **Plex**, **Jellyfin**, and **Emby** out of the box. Choose your server during setup — the wizard dynamically adapts fields and instructions for each.

<table>
<tr>
<td align="center"><b>📺 Plex</b></td>
<td align="center"><b>🟣 Jellyfin</b></td>
<td align="center"><b>🟢 Emby</b></td>
</tr>
<tr>
<td><img src="docs/setup-plex.png" alt="Plex Setup" width="300"></td>
<td><img src="docs/setup-jellyfin.png" alt="Jellyfin Setup" width="300"></td>
<td><img src="docs/setup-emby.png" alt="Emby Setup" width="300"></td>
</tr>
</table>

Behavioral differences worth knowing:

- **Plex**: history is collected per library section from `recentlyViewed` using the configured token; Recommendarr has no per-user selector. Section results are concatenated and then sliced rather than globally sorted by `lastViewedAt`, so cross-section recency ordering is approximate.
- **Jellyfin / Emby**: history is per selected user, but the query requests only `Movie`/`Series` items with `IsPlayed=true`. Individual episodes are not requested, and series must satisfy the server's played flag.

Optionally, you can also connect **[Floppy](https://github.com/dannyvfilms/Floppy)** — a self-hosted media tracker — to merge its watch history with your media server's. This is handy if you log things watched outside Plex/Jellyfin/Emby. When the two sources disagree, you choose what takes precedence (media server, Floppy, or merge both) in the setup wizard or under **Settings → Media Server**. Marking a recommendation as **Already watched** also marks that title as watched in Floppy, keeping the tracker in sync.

## 🚀 Getting Started

Recommendarr is designed to be ridiculously easy to spin up, primarily via Docker. All configuration and API keys are handled entirely through the Web UI during the initial Setup Wizard (environment variables also work — see [Environment Variables](#-environment-variables)).

### Option 1: Docker Compose (Recommended)

1. Create a `docker-compose.yml` file:
```yaml
services:
  recommendarr:
    image: ghcr.io/panic3564/recommendarr:latest
    container_name: recommendarr
    ports:
      - "3000:3000"
    environment:
      - DATABASE_PATH=/app/data/recommendarr.db
    volumes:
      - recommendarr-data:/app/data
    restart: unless-stopped

volumes:
  recommendarr-data:
```

2. Start the container:
```bash
docker-compose up -d
```

### Option 2: Docker CLI (`docker run`)

If you prefer to run the container directly without Compose:
```bash
docker run -d \
  --name recommendarr \
  -p 3000:3000 \
  -e DATABASE_PATH=/app/data/recommendarr.db \
  -v recommendarr-data:/app/data \
  --restart unless-stopped \
  ghcr.io/panic3564/recommendarr:latest
```

### Option 3: Local Node.js Development
If you want to run from source or contribute to development:

1. Clone the repository:
```bash
git clone https://github.com/panic3564/recommendarr.git
cd recommendarr
```
2. Install dependencies:
```bash
npm install
```
3. Start the development server:
```bash
npm run dev
```

> **Build note:** `npm run build` downloads the Fraunces and Space Grotesk fonts from Google Fonts at build time, so building from source requires network access to `fonts.googleapis.com` (the CI Docker build has this).

## ⚙️ Initial Setup Wizard

No matter which deployment method you choose, open your browser and navigate to:
**[http://localhost:3000](http://localhost:3000)**

On your first visit, you will be greeted by the **Setup Wizard**, which will walk you through setting up your ecosystem in 6 easy steps:

1. **Media Server**: Connect Plex, Jellyfin, or Emby to allow Recommendarr to read your Watch History. For Jellyfin/Emby, pick the user whose watch history should be analyzed (auto-discovered after a successful test). Add the required TMDb key and, optionally, Floppy here.
2. **Sonarr (optional)**: Connect Sonarr for direct TV adds, or skip it. Quality profiles and root folders can be auto-discovered.
3. **Radarr (optional)**: Connect Radarr for direct movie adds, or skip it. Quality profiles and root folders can be auto-discovered.
4. **Seerr (optional)**: Connect Seerr (Jellyseerr/Overseerr) to route requests through it, or skip it to use direct Sonarr/Radarr adds.
5. **AI Recommender (Optional)**: Provide an OpenAI API key, or point to a local LLM such as Ollama (e.g. model `qwen2.5:7b` at `http://localhost:11434/v1`, no API key needed — see [AI Providers](#-ai-providers-openai-ollama-and-other-local-llms)) for context-aware, personalized recommendations.
6. **Review**: Confirm the discovered defaults and finish setup. The review uses the server's effective configuration, including environment-provided values and secrets that are intentionally blank in the form.

When setup is complete, UI changes are saved to the `recommendarr.db` SQLite database inside your Docker volume. Unchanged values supplied by environment variables are not copied into the database or overridden. The scheduler starts only after setup is complete.

*If you ever need to change API keys or URLs later, simply click on the **Settings** tab in the app.*

## 🔑 TMDb API Key (Required)

Recommendarr uses [TMDb](https://www.themoviedb.org/) for all movie/series metadata, posters, similar-title discovery, and keyword/creator search. A free TMDb API key is required — get one at [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) (free tier, read-only).

Provide the key in either of these ways:

1. **Web UI (recommended)**: Enter the key in step 1 of the Setup Wizard or under **Settings → Media Server**, then test the connection. Leave a secret field blank to keep the existing key.
2. **Environment variable**: Set `TMDB_API_KEY` on the container, e.g. in `docker-compose.yml`:
   ```yaml
   services:
     recommendarr:
       image: ghcr.io/panic3564/recommendarr:latest
       environment:
         - TMDB_API_KEY=your_tmdb_api_key_here
       # ...rest of your compose config
   ```

If both are set, the value saved in the Web UI takes precedence over the environment variable. Without a key, engine runs will log a warning, and a run fails outright if TMDb cannot match any watched titles.

## 🤖 AI Providers (OpenAI, Ollama, and other local LLMs)

The AI engine talks to any **OpenAI-compatible** `/v1/chat/completions` endpoint. Configure it under **Settings → AI** (or step 5 of the Setup Wizard):

| Field | OpenAI (cloud) | Ollama (local) |
|---|---|---|
| Provider URL | `https://api.openai.com/v1` | `http://localhost:11434/v1` |
| Model | `gpt-4o` | `qwen2.5:7b` |
| API key | Your OpenAI key | Leave empty — no key needed |

### Using Ollama locally

1. Install and start Ollama: [ollama.com](https://ollama.com)
2. Pull a model (this example uses **qwen2.5:7b** — check [ollama.com/library](https://ollama.com/library) for more, and run `ollama list` to see what you already have installed):
   ```bash
   ollama pull qwen2.5:7b
   ```
3. In Recommendarr, enable **AI recommendations** and set:
   - **Provider URL**: `http://localhost:11434/v1`
   - **Model**: `qwen2.5:7b`
   - **API key**: leave empty
4. Click **Test connection**, then save.

> **Running Recommendarr in Docker?** `localhost` inside the container is not your host. Use `http://host.docker.internal:11434/v1` as the Provider URL instead, and on Linux add `extra_hosts: ["host.docker.internal:host-gateway"]` to your compose service. Alternatively, put Ollama on the same Docker network and use its service name, e.g. `http://ollama:11434/v1`.

> **Model tips:** larger models give better JSON reasoning but need more RAM/VRAM and respond slower. `qwen2.5:7b` is a good starting point on modest hardware; try `qwen2.5:14b`, `llama3.1:8b`, or `mistral:7b` for different trade-offs. The model name you enter must exactly match a model pulled in Ollama (`ollama list`).

> **How AI titles are handled:** the LLM's suggestions are treated as hints — titles are re-matched against TMDb by name to resolve posters, genres, ratings, and IDs, so a hallucinated TMDb ID from the model is usually corrected. If the title can't be matched on TMDb, the raw AI suggestion (including any model-provided ID) is kept.

## 🗂 Settings Reference

All settings live under the **Settings** tab, split into tabs. Values saved in the UI are stored in SQLite and take precedence over environment variables; defaults apply otherwise. Forms start from the effective server configuration, and only fields you change are sent when saving or testing a connection. This preserves environment-provided values instead of accidentally persisting blank or default values over them. Secret fields (API keys, tokens, webhook URLs) are never sent back to the browser — the API only reports whether each secret is set — and an empty value means "keep the existing one". Cron validation uses the effective schedule even when only another setting changes.

| Tab | What you can configure |
|---|---|
| **Media Server** | Server type (Plex/Jellyfin/Emby), URL, API key or Plex token, user ID (Jellyfin/Emby) with auto-discovered user list, optional **Floppy** tracker merge (URL, API token, conflict precedence), and the **TMDb API key** |
| **Arr Apps** | Sonarr & Radarr URLs/keys, default quality profile and root folder (auto-discovered), optional **tag** applied to items added directly to Sonarr/Radarr (created automatically if missing; not applied to Seerr-routed requests), and **Seerr** URL/key for request routing |
| **AI** | Enable/disable AI recommendations, provider URL, model, API key (may be empty for local LLMs) |
| **Automation** | Scheduler enable + cron schedule (presets or custom, with a live next-run preview), max recommendations per run (default 20), watch history depth (default 50), and **auto-add** toggle |
| **Notifications** | Discord webhook and/or Telegram bot token + chat ID with test buttons, plus per-event toggles: run complete, new recommendations, errors |
| **Advanced** | Feedback analytics — preferred/avoided genres and media types, rejection-reason breakdown, and the generated learning summary (read-only) |

Additional notes:

- **WATCH_REGION** (used for streaming-provider availability filters) is currently **env-only** — there is no field for it in the UI. Default: `US`.
- Saved secrets **cannot be cleared** from the UI (blank means "keep"); to rotate a key, type a new value. There is also no UI to re-run the setup wizard once `setup_complete` is set.

### Adding to your library

- With **Seerr configured**, approving a recommendation (or auto-add) creates a request in Seerr, which forwards it to Sonarr/Radarr using its own quality profiles, root folders, and search settings. Movie and TV request identities are tracked separately, and an "already requested" response is treated as a successful idempotent result. The add modal skips profile/folder selection in this mode.
- Without Seerr, approving opens a modal to choose the **quality profile**, **root folder**, and whether to **search immediately**, then adds the title directly to Radarr or Sonarr. Title matching is release-year aware when a year is known, with TMDb/TVDb ID fallback, and applies your configured tag. Recommendations are looked up directly by ID, so older entries can still be added.

## 🔔 Notifications

Enable Discord and/or Telegram under **Settings → Notifications** and press **Send test** to verify delivery. After each engine run (manual or scheduled), including runs that fail before completion, the notification step evaluates a summary containing watched items analyzed, TMDb/AI candidates, new recommendations saved, items added, and the latest error if any. With **Run complete** on (default), every ended run notifies; with it off, you are notified only when a run produced new recommendations (**New recommendations**) and/or recorded errors (**Errors**). Discord and Telegram message-length limits are enforced.

## 🔧 Environment Variables

Every UI setting has an env-var equivalent. Precedence: **Web UI (SQLite) → environment variable → built-in default**.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_PATH` | `./data/recommendarr.db` | SQLite database location (always env-only) |
| `MEDIA_SERVER_TYPE` | `plex` | `plex`, `jellyfin`, or `emby` |
| `MEDIA_SERVER_URL` | — | Media server URL |
| `MEDIA_SERVER_API_KEY` | — | Jellyfin/Emby API key |
| `PLEX_TOKEN` | — | Plex token (used if set, else `MEDIA_SERVER_API_KEY`) |
| `MEDIA_SERVER_USER_ID` | — | Jellyfin/Emby user ID to read watch history for |
| `FLOPPY_ENABLED` | `false` | Merge watch history from a Floppy tracker (optional) |
| `FLOPPY_URL` | — | Floppy instance URL |
| `FLOPPY_API_KEY` | — | Floppy API token (Settings → Access & Tokens → API Token) |
| `WATCH_HISTORY_PRECEDENCE` | `media_server` | Conflict resolution between media server and Floppy: `media_server`, `floppy`, or `merge` |
| `TMDB_API_KEY` | — | TMDb API key (required) |
| `WATCH_REGION` | `US` | ISO 3166-1 region used for streaming-provider availability filters (env-only, no UI field) |
| `SONARR_URL` / `SONARR_API_KEY` | — | Sonarr connection |
| `SONARR_QUALITY_PROFILE_ID` | `1` | Default quality profile for direct adds |
| `SONARR_ROOT_FOLDER` | `/tv` | Default root folder for direct adds |
| `SONARR_TAG` | — | Tag applied to series added directly to Sonarr |
| `RADARR_URL` / `RADARR_API_KEY` | — | Radarr connection |
| `RADARR_QUALITY_PROFILE_ID` | `1` | Default quality profile for direct adds |
| `RADARR_ROOT_FOLDER` | `/movies` | Default root folder for direct adds |
| `RADARR_TAG` | — | Tag applied to movies added directly to Radarr |
| `SEERR_URL` / `SEERR_API_KEY` | — | Seerr (Jellyseerr/Overseerr) connection |
| `AI_ENABLED` | `false` | Enable AI recommendations |
| `AI_PROVIDER_URL` | `https://api.openai.com/v1` | OpenAI-compatible endpoint |
| `AI_API_KEY` | — | API key (may be empty for local LLMs) |
| `AI_MODEL` | `gpt-4o` | Model name |
| `SCHEDULER_ENABLED` | `true` | Enable the cron scheduler |
| `CRON_SCHEDULE` | `0 0,8,16 * * *` | Run cadence |
| `AUTO_ADD` | `false` | Auto-request new recommendations without manual approval |
| `MAX_RECOMMENDATIONS_PER_RUN` | `20` | Maximum eligible candidates processed and new recommendations saved per run |
| `WATCH_HISTORY_LIMIT` | `50` | Watch history depth fetched per run |
| `DISCORD_ENABLED` / `DISCORD_WEBHOOK_URL` | `false` / — | Discord notifications |
| `TELEGRAM_ENABLED` / `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | `false` / — / — | Telegram notifications |
| `NOTIFY_ON_RUN_COMPLETE` / `NOTIFY_ON_NEW_RECOMMENDATIONS` / `NOTIFY_ON_ERRORS` | `true` | Per-event notification toggles |

Boolean env vars must be the exact lowercase string `true` to count as enabled (`1`, `TRUE`, `yes` all evaluate to false).

> **Env-only deployments:** effective environment values are visible in the Settings form. Saving sends only fields changed in the UI, so unchanged environment-provided URLs, schedules, limits, and other values are not persisted over or hidden by blank defaults.

## 💾 Data & Persistence

All state lives in a single SQLite database (`DATABASE_PATH`, default `/app/data/recommendarr.db` in Docker) using WAL mode:

- `recommendations` — surfaced titles with status (`pending` / `approved` / `rejected` / `added`; `approved` is schema-reserved and not currently set by the UI), source (`tmdb` / `ai`), feedback, and metadata. TMDb duplicate checks are namespaced by media type so a movie and series can share a numeric ID safely.
- `settings` — UI-saved configuration changes (not a copy of unchanged environment-provided values).
- `logs` — engine, scheduler, connector, and notification activity (viewable and clearable on the Logs page). **The logs table grows indefinitely** — there is no automatic retention; clear it manually from the Logs page. The dashboard reads the complete latest run by log ID, with a bounded 250-entry fallback for legacy logs that have no run-start marker.

Timestamps are stored as UTC strings (`datetime('now')`). The UI explicitly interprets SQLite timestamps as UTC and then displays them in the browser's local timezone.

Back up the Docker volume (`recommendarr-data`) to preserve settings, history, and logs.

## 🔌 API Overview

The web UI talks to these internal API routes (all JSON, no authentication — see [Security Notes](#-security-notes)):

| Route | Purpose |
|---|---|
| `GET /api/engine` | Engine run status (`{ running }`) |
| `POST /api/engine` | Trigger a run (optional `filters` body). **Synchronous** — the response returns only when the run finishes, which can take minutes; plan for reverse-proxy timeouts |
| `GET /api/recommendations` | List recommendations (`status`, `limit`, `offset` params; `counts=true` for counts only) |
| `PATCH /api/recommendations` | Actions: `approve` (add to library, optional `qualityProfileId`/`rootFolderPath`/`searchForContent`), `reject` (with `feedbackReason`/`feedbackNotes`), `already_watched` (rejects + syncs Floppy), `pending` (return to queue) |
| `GET /api/dashboard` | Aggregated stats: last run (parsed from logs), pipeline, approval rate, scheduler + feedback profile |
| `GET /api/settings` | Read config (secrets omitted, only "is set" flags) + setup status |
| `PUT /api/settings` | Save settings (blank secret = keep existing) |
| `POST /api/test-connection` | Test any service (media server, Floppy, Sonarr, Radarr, Seerr, AI, TMDb, Discord, Telegram) with unsaved values |
| `GET /api/scheduler-preview` | Validate a cron expression and preview its next run |
| `GET /api/arr-options?type=movie\|series` | Quality profiles and root folders from Radarr/Sonarr |
| `GET /api/trailer?tmdbId=&type=` | YouTube trailer key for a title |
| `GET /api/logs` / `DELETE /api/logs` | Read (level/limit/offset params) / clear logs |
| `GET /api/media-image?path=` | Server-side image proxy (`/library/...` Plex paths and `/Items/...` Jellyfin/Emby paths) so the media-server token never reaches the browser |

## ⚠️ Known Limitations & Quirks

Documented current behavior that may surprise you (many are candidates for future fixes):

- **No authentication** — every API route is open. Run on a trusted LAN or behind an authenticating reverse proxy only.
- **Plex history has no per-user selector in Recommendarr.** **Jellyfin/Emby queries exclude episodes and require the series played flag.**
- **No request timeouts** on most outbound HTTP clients (media server, Sonarr/Radarr/Seerr, TMDb, notifications) — a hung service can stall a run until the TCP stack gives up. Only the Floppy client sets an explicit timeout (15 s).
- **No way to delete recommendations** (only status changes), clear a saved secret, or re-run the setup wizard from the UI.

## 🔒 Security Notes

- Recommendarr ships **without authentication** — it is intended to be reachable only on your local network or behind a reverse proxy with auth. Do not expose it publicly.
- Secret values are never returned to the browser; the settings API only reports whether each secret is set (`hasApiKey`-style flags). Blank secret fields on save mean "keep the existing value".
- Plex/Jellyfin/Emby images can be loaded through the server-side `/api/media-image` proxy so access tokens stay on the server. The proxy only allows `/library/...` and `/Items/...` image paths on the configured media server. (Note: recommendation posters come from TMDb's public image CDN and don't need the proxy.)

## 🏗 Built With
- [Next.js](https://nextjs.org/) (App Router, API routes, standalone Docker output)
- [Better-SQLite3](https://github.com/WiseLibs/better-sqlite3) (zero-config embedded DB)
- [TMDb API](https://www.themoviedb.org/) (metadata & discovery)
- [node-cron](https://github.com/node-cron/node-cron) (scheduler)
- [Docker](https://www.docker.com/) (multi-arch `linux/amd64` + `linux/arm64` images on GHCR — published on version tags *and* on every push to `main`)

## 🧪 Development & Testing

```bash
npm run dev       # dev server
npm run build     # production build (needs network for Google Fonts)
npm run lint      # eslint
npx tsc --noEmit  # typecheck
npx vitest run    # tests
```

Tests live in `tests/` and include mocked engine, TMDb, Seerr, Floppy, database, settings-route, settings-form, genre, and UI-utility coverage. Live TMDb/AI tests are **opt-in** so missing or placeholder credentials do not cause failures or unexpected network calls. To run them explicitly, set `RUN_LIVE_TESTS=true` and provide a real `TMDB_API_KEY` and/or enable AI with `AI_ENABLED=true` plus `AI_API_KEY` (or an OpenAI-compatible local provider).

The GitHub Actions `Test` workflow runs typecheck + the normal vitest suite on every PR and push to `main`; the `Docker` workflow builds and pushes multi-arch images on version tags, releases, and every push to `main`.

## 🤝 Contribution
Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/panic3564/recommendarr/issues).
