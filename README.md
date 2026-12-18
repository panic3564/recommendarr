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
- **Learning Feedback Loop**: Every rejection (with a structured reason) and every add feeds a feedback profile that boosts/penalizes genres, media types, languages, and previously rejected titles in future runs.
- **Seerr Integration**: Approved recommendations are requested through Seerr (Jellyseerr/Overseerr), which routes them into Radarr and Sonarr using its own profiles and folders. Falls back to direct Sonarr/Radarr adds (with quality profile, root folder, search toggle, and an optional tag) when Seerr isn't configured.
- **Run Studio Filters**: Shape each manual run with genre, year range, language, media type, minimum rating, streaming-provider, and free-text "vibe" filters. Genre/year/language/media-type filters are enforced on all candidates; minimum-rating shapes TMDb `/discover` results and the AI prompt, while provider filters shape `/discover` only (see [Known Limitations](#-known-limitations--quirks) for the exact scope).
- **Automation**: Built-in cron scheduler with schedule presets and a next-run preview (enabled by default, three times daily), plus optional **auto-add** that sends surfaced recommendations straight to Seerr/Sonarr/Radarr without manual triage.
- **Notifications**: Run summaries and error alerts via **Discord** webhooks and/or **Telegram** bots, with per-event toggles.
- **Guided Setup Wizard**: A discovery-first, 6-step onboarding UI that tests each connection and auto-fills users, quality profiles, and root folders, with a final review screen.
- **UI-Driven Configuration**: Settings are editable from the web UI and persisted in a lightweight SQLite database. Secrets are never sent to the browser — leave a secret field blank to keep the stored value.
- **Observability**: Dashboard with pipeline stats, last-run summary, approval rate and feedback signals; a full Logs page with level filtering and clearing.

## 🧠 How the Engine Works

Every run (manual from the Dashboard, or scheduled) follows the same pipeline:

1. **Library snapshot** — Fetches the full Radarr movie list, Sonarr series list, and existing Seerr requests so duplicates can be skipped cheaply.
2. **Watch history** — Pulls your most recently played items (configurable depth, default 50) from the configured media server, optionally merged with a **Floppy** tracker (precedence: media server wins, Floppy wins, or merge both).
3. **Smart sampling** — Scores watched items by rating, play count, and recency (plus a small random jitter for variety), then picks the top 10 as seeds.
4. **TMDb baseline** — For each seed, fetches TMDb recommendations + similar titles. If TMDb cannot match *any* seed title, the whole run fails loudly (check your TMDb API key and library metadata) instead of silently producing nothing.
5. **Filter-driven discovery** — Runs when filters are set *or* when a language preference is inferred from your watch history (which happens on most runs). TMDb `/discover` adds genre/year/language/rating/provider-filtered titles from a random page (1–3) for variety. Unless you set a minimum rating, discover applies a built-in floor of TMDb rating ≥ 7.0 with ≥ 300 votes. Director "creator following" adds works by the directors of your top 2 watched movies (that have a known TMDb ID), and AI taste-profile keywords feed dynamic keyword discovery.
6. **AI blend (optional)** — Generates a psychological Taste Profile from your history and asks the LLM for new titles, with all active filters injected as hard constraints (including a strict "do not recommend rejected titles" list). AI titles are re-resolved against TMDb by title to fill in posters, genres, and ratings.
7. **Scoring & dedup** — All candidates are scored (TMDb rating, AI bonus, feedback-profile genre/type boosts and penalties, language preference, rejected-title suppression), deduplicated by TMDb ID/title, and skipped if already in Radarr/Sonarr, already requested in Seerr, already watched, or previously rejected.
8. **Save & optional auto-add** — Survivors are saved as `pending` recommendations. If auto-add is enabled, each surfaced candidate is requested via Seerr or added directly to Sonarr/Radarr and marked `added`. Note that auto-add processes *every* surfaced candidate that isn't already in your library — including titles still pending from earlier runs — not only brand-new ones.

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

1. **Media Server**: Connect Plex, Jellyfin, or Emby to allow Recommendarr to read your Watch History. For Jellyfin/Emby, pick the user whose watch history should be analyzed (auto-discovered after a successful test). Floppy can optionally be added here to merge in extra watch history.
2. **Sonarr**: Connect your Sonarr instance for handling TV Series. Quality profiles and root folders are auto-discovered.
3. **Radarr**: Connect your Radarr instance for handling Movies. Quality profiles and root folders are auto-discovered.
4. **Seerr**: Connect your Seerr (Jellyseerr/Overseerr) instance so recommendations are requested through it.
5. **AI Recommender (Optional)**: Provide an OpenAI API key, or point to a local LLM such as Ollama (e.g. model `qwen2.5:7b` at `http://localhost:11434/v1`, no API key needed — see [AI Providers](#-ai-providers-openai-ollama-and-other-local-llms)) for context-aware, hyper-personalized recommendations.
6. **Review**: Confirm the discovered defaults and save the full stack before the first run.

Once setup is complete, settings are permanently saved to the `recommendarr.db` SQLite database inside your Docker volume.

*If you ever need to change API keys or URLs later, simply click on the **Settings** tab in the app.*

> **Wizard caveats (current behavior):**
> - The Sonarr, Radarr, and Seerr steps currently **require** a URL + API key to continue — there is no "skip" button yet, even though Seerr (and direct Sonarr/Radarr adds) are optional at runtime. If you don't use one of these services, fill in the fields anyway or set `setup_complete` via the API.
> - The wizard does **not** collect the required **TMDb API key** (despite the AI step's "TMDb is already configured" hint). Add it under **Settings → Media Server → TMDb API key** (or set `TMDB_API_KEY`) before the first run, otherwise runs fail with a TMDb error.
> - The scheduler is **enabled by default** (`0 0,8,16 * * *`) and is not gated on setup completion — a fresh, unconfigured instance will attempt scheduled runs and log connection errors until you finish setup or disable it.

## 🔑 TMDb API Key (Required)

Recommendarr uses [TMDb](https://www.themoviedb.org/) for all movie/series metadata, posters, similar-title discovery, and keyword/creator search. A free TMDb API key is required — get one at [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api) (free tier, read-only).

Provide the key in either of these ways:

1. **Web UI (recommended)**: Open **Settings → Media Server** and paste the key into the **TMDb API key** field, then click **Test connection** to verify it. Leave the field blank to keep the existing key.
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

All settings live under the **Settings** tab, split into tabs. Values saved in the UI are stored in SQLite and take precedence over environment variables; defaults apply otherwise. Secret fields (API keys, tokens, webhook URLs) are never sent back to the browser — the API only reports whether each secret is set — and an empty value on save means "keep the existing one".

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
- The notification channel badges read the current form fields, so a previously saved Discord/Telegram credential can show "Needs config" after a reload until you re-test or re-enter it — the underlying saved value is still used for sending.

### Adding to your library

- With **Seerr configured**, approving a recommendation (or auto-add) creates a request in Seerr, which forwards it to Sonarr/Radarr using its own quality profiles, root folders, and search settings. The add modal skips profile/folder selection in this mode.
- Without Seerr, approving opens a modal to choose the **quality profile**, **root folder**, and whether to **search immediately**, then adds the title directly to Radarr (movies, matched by title for correctness) or Sonarr (series, matched by title with TVDb fallback), applying your configured tag.
- "Add to library" looks the recommendation up among the **50 most recently created** rows; for older entries it reports "Recommendation not found". Reject / return-to-queue / already-watched actions work on any entry.

## 🔔 Notifications

Enable Discord and/or Telegram under **Settings → Notifications** and press **Send test** to verify delivery. After each engine run that **reaches completion** (manual or scheduled) a summary is sent — watched items analyzed, TMDb/AI candidates, new recommendations saved, items added, and the first recorded error if any. The event toggles work as follows: with **Run complete** on (default), every finished run notifies; with it off, you are notified only when a run produced new recommendations (**New recommendations**) and/or recorded errors (**Errors**).

> **Current limitation:** runs that abort early — e.g. the media server is unreachable, watch history is empty, or TMDb cannot match any watched title — are logged but do **not** trigger a notification, because the notification is only sent at the end of a completed run.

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
| `MAX_RECOMMENDATIONS_PER_RUN` | `20` | Cap on TMDb candidates per run |
| `WATCH_HISTORY_LIMIT` | `50` | Watch history depth fetched per run |
| `DISCORD_ENABLED` / `DISCORD_WEBHOOK_URL` | `false` / — | Discord notifications |
| `TELEGRAM_ENABLED` / `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | `false` / — / — | Telegram notifications |
| `NOTIFY_ON_RUN_COMPLETE` / `NOTIFY_ON_NEW_RECOMMENDATIONS` / `NOTIFY_ON_ERRORS` | `true` | Per-event notification toggles |

Boolean env vars must be the exact lowercase string `true` to count as enabled (`1`, `TRUE`, `yes` all evaluate to false).

> **Env-only deployments, read this before saving in the UI:** the Settings form is populated from SQLite only, so env-provided values are invisible in the form. Saving the Settings page writes **every** form field to SQLite — including blank/default ones — and a saved (even empty) value takes precedence over the env var. Secret fields are protected (blank = keep existing), but non-secret values such as URLs, cron schedule, and limits will be overridden by whatever the form shows. Either fill in the form before saving, or avoid saving in the UI on purely env-configured instances.

## 💾 Data & Persistence

All state lives in a single SQLite database (`DATABASE_PATH`, default `/app/data/recommendarr.db` in Docker) using WAL mode:

- `recommendations` — every surfaced title with status (`pending` / `rejected` / `added`; `approved` exists in the schema but is unused), source (`tmdb` / `ai`), feedback, and metadata. Duplicates are prevented by TMDb ID + media type.
- `settings` — all UI-saved configuration.
- `logs` — engine, scheduler, connector, and notification activity (viewable and clearable on the Logs page). **The logs table grows indefinitely** — there is no automatic retention; clear it manually from the Logs page. Note the dashboard derives its "last run" summary by parsing the most recent ~250 log lines, so very verbose runs can push the run start out of that window.

Timestamps are stored as UTC strings (`datetime('now')`). The UI parses them as local time, so displayed log/recommendation times can appear offset by your timezone offset.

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
- **Setup wizard** cannot skip Sonarr/Radarr/Seerr and does not collect the TMDb key (see wizard caveats above).
- **Scheduler runs before setup is complete** (enabled by default). Settings saves sync it immediately, and a background watcher also re-syncs it every ~30 seconds.
- **UI saves override env vars** for non-secret values (see the env-var warning above).
- **Genre filters are movie-leaning**: the selectable genre list uses TMDb movie genre names. TV-specific genres (e.g. "Sci-Fi & Fantasy", "Action & Adventure") aren't selectable, and series carrying those labels can be filtered out when you pick the movie-named equivalent (e.g. "Sci-Fi").
- **Minimum-rating and provider filters do not constrain every candidate**: minimum-rating shapes TMDb `/discover` results and the AI prompt; provider filters shape `/discover` only. Baseline recommendations generated from watched seeds are not re-checked against either filter. Discover also applies a built-in rating ≥ 7.0 / ≥ 300 votes floor when no minimum rating is set, even though the UI says "No rating floor".
- **Seerr duplicate checks key on TMDb ID alone** (no media type). TMDb movie and TV ID spaces are independent and can collide numerically, so a requested TV show can very occasionally cause an unrelated movie to be skipped as "already requested".
- **Auto-add** processes all surfaced candidates (including still-pending titles from previous runs), not just newly created ones.
- **"Add to library" is limited to the 50 most recent recommendations** (older ones report "not found"); other actions are unaffected.
- **Error notifications only fire for completed runs**; early aborts are log-only. The summary's "Latest error" line actually shows the *first* recorded error.
- **TMDb candidate counts** in the run summary/dashboard are logged before creator-following and keyword discovery additions, so they undercount the true candidate total.
- **Plex history has no per-user selector in Recommendarr** and is merged per section rather than globally sorted, so cross-section recency ordering is approximate. **Jellyfin/Emby queries exclude episodes and require the series played flag.**
- **UI timestamps can appear timezone-shifted** (UTC storage parsed as local time), and the Settings notification badges can show "Needs config" for credentials that are actually saved.
- **No request timeouts** on most outbound HTTP clients (media server, Sonarr/Radarr/Seerr, TMDb, notifications) — a hung service can stall a run until the TCP stack gives up. Only the Floppy client sets an explicit timeout (15 s).
- **No way to delete recommendations** (only status changes), clear a saved secret, or re-run the setup wizard from the UI.

## 🔒 Security Notes

- Recommendarr ships **without authentication** — it is intended to be reachable only on your local network or behind a reverse proxy with auth. Do not expose it publicly.
- Secret values are never returned to the browser; the settings API only reports whether each secret is set (`hasApiKey`-style flags). Blank secret fields on save mean "keep the existing value".
- Plex/Jellyfin/Emby images can be loaded through the server-side `/api/media-image` proxy so access tokens stay on the server. The proxy only allows `/library/...` and `/Items/...` image paths on the configured media server. (Note: recommendation posters come from TMDb's public image CDN and don't need the proxy.)
- The settings API accepts any key names (no whitelist validation) — another reason not to expose it publicly.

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

Tests live in `tests/` and mix mocked integration tests (engine, Floppy merge logic) with **live** TMDb/AI tests:

- **TMDb live tests** (`tmdb.integration.test.ts`) hit the real API and **require `TMDB_API_KEY` plus network access** — without them they fail rather than skip, so set the env var or expect those few failures locally. CI provides the secret on trusted branches, but fork PRs may not receive it.
- **AI live tests** (`ai-recommender.integration.test.ts`) self-skip when AI is disabled or no `AI_API_KEY` is set.

The GitHub Actions `Test` workflow runs typecheck + vitest on every PR and push to `main`; the `Docker` workflow builds and pushes multi-arch images on version tags, releases, and every push to `main`.

## 🤝 Contribution
Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/panic3564/recommendarr/issues).
