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
- **Run Studio Filters**: Shape each manual run with genre, year range, language, media type, minimum rating, streaming-provider, and free-text "vibe" filters — applied to both TMDb discovery and the AI prompt.
- **Automation**: Built-in cron scheduler with schedule presets and a next-run preview, plus optional **auto-add** that sends new recommendations straight to Seerr/Sonarr/Radarr without manual triage.
- **Notifications**: Run summaries and error alerts via **Discord** webhooks and/or **Telegram** bots, with per-event toggles.
- **Guided Setup Wizard**: A discovery-first, 6-step onboarding UI that tests each connection and auto-fills users, quality profiles, and root folders, with a final review screen.
- **UI-Driven Configuration**: Settings are editable from the web UI and persisted in a lightweight SQLite database. Secrets are never sent to the browser in plaintext — leave a secret field blank to keep the stored value.
- **Observability**: Dashboard with pipeline stats, last-run summary, approval rate and feedback signals; a full Logs page with level filtering and clearing.

## 🧠 How the Engine Works

Every run (manual from the Dashboard, or scheduled) follows the same pipeline:

1. **Library snapshot** — Fetches the full Radarr movie list, Sonarr series list, and existing Seerr requests so duplicates can be skipped cheaply.
2. **Watch history** — Pulls your most recently played items (configurable depth, default 50) from the configured media server.
3. **Smart sampling** — Scores watched items by rating, play count, and recency, then picks the top 10 as seeds.
4. **TMDb baseline** — For each seed, fetches TMDb recommendations + similar titles. If TMDb cannot match *any* seed title, the whole run fails loudly (check your TMDb API key and library metadata) instead of silently producing nothing.
5. **Filter-driven discovery** — When filters are set (or a language preference is inferred from your watch history), TMDb `/discover` adds genre/year/language/rating/provider-filtered titles. Director "creator following" adds works by the directors of your top movies, and AI taste-profile keywords feed dynamic keyword discovery.
6. **AI blend (optional)** — Generates a psychological Taste Profile from your history and asks the LLM for new titles, with all active filters injected as hard constraints (including a strict "do not recommend rejected titles" list).
7. **Scoring & dedup** — All candidates are scored (TMDb rating, AI bonus, feedback-profile genre/type boosts and penalties, language preference, rejected-title suppression), deduplicated by TMDb ID/title, and skipped if already in Radarr/Sonarr, already requested in Seerr, already watched, or previously rejected.
8. **Save & optional auto-add** — Survivors are saved as `pending` recommendations. If auto-add is enabled, each is requested via Seerr or added directly to Sonarr/Radarr and marked `added`.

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

## 🗂 Settings Reference

All settings live under the **Settings** tab, split into tabs. Values saved in the UI are stored in SQLite and take precedence over environment variables; defaults apply otherwise. Secret fields (API keys, tokens, webhook URLs) are masked in the UI and an empty value on save means "keep the existing one".

| Tab | What you can configure |
|---|---|
| **Media Server** | Server type (Plex/Jellyfin/Emby), URL, API key or Plex token, user ID (Jellyfin/Emby) with auto-discovered user list, optional **Floppy** tracker merge (URL, API token, conflict precedence), and the **TMDb API key** |
| **Arr Apps** | Sonarr & Radarr URLs/keys, default quality profile and root folder (auto-discovered), optional **tag** applied to items added directly to Sonarr/Radarr (created automatically if missing; not applied to Seerr-routed requests), and **Seerr** URL/key for request routing |
| **AI** | Enable/disable AI recommendations, provider URL, model, API key (may be empty for local LLMs) |
| **Automation** | Scheduler enable + cron schedule (presets or custom, with a live next-run preview), max recommendations per run (default 20), watch history depth (default 50), and **auto-add** toggle |
| **Notifications** | Discord webhook and/or Telegram bot token + chat ID with test buttons, plus per-event toggles: run complete, new recommendations, errors |
| **Advanced** | Feedback analytics — preferred/avoided genres and media types, rejection-reason breakdown, and the generated learning summary |

### Adding to your library

- With **Seerr configured**, approving a recommendation (or auto-add) creates a request in Seerr, which forwards it to Sonarr/Radarr using its own quality profiles, root folders, and search settings. The add modal skips profile/folder selection in this mode.
- Without Seerr, approving opens a modal to choose the **quality profile**, **root folder**, and whether to **search immediately**, then adds the title directly to Radarr (movies, matched by title for correctness) or Sonarr (series, matched by title with TVDb fallback), applying your configured tag.

## 🔔 Notifications

Enable Discord and/or Telegram under **Settings → Notifications** and press **Send test** to verify delivery. After each engine run (manual or scheduled) a summary is sent — watched items analyzed, TMDb/AI candidates, new recommendations saved, items added, and the latest error if any. Use the event toggles to notify only on run completion, only when new recommendations appear, and/or on errors.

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
| `WATCH_REGION` | `US` | ISO 3166-1 region used for streaming-provider availability filters |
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

## 💾 Data & Persistence

All state lives in a single SQLite database (`DATABASE_PATH`, default `/app/data/recommendarr.db` in Docker) using WAL mode:

- `recommendations` — every surfaced title with status (`pending` / `rejected` / `added`), source (`tmdb` / `ai`), feedback, and metadata. Duplicates are prevented by TMDb ID + media type.
- `settings` — all UI-saved configuration.
- `logs` — engine, scheduler, connector, and notification activity (viewable and clearable on the Logs page).

Back up the Docker volume (`recommendarr-data`) to preserve settings, history, and logs.

## 🔌 API Overview

The web UI talks to these internal API routes (all JSON):

| Route | Purpose |
|---|---|
| `GET/POST /api/engine` | Engine run status / trigger a run (optional `filters` body) |
| `GET/PATCH /api/recommendations` | List recommendations (status filter, pagination, counts) / approve-add, reject with feedback, return to queue |
| `GET /api/dashboard` | Aggregated stats: last run, pipeline, approval rate, scheduler + feedback profile |
| `GET/PUT /api/settings` | Read (secrets masked) / save settings |
| `POST /api/test-connection` | Test any service (media server, Sonarr, Radarr, Seerr, AI, TMDb, Discord, Telegram) with unsaved values |
| `GET /api/scheduler-preview` | Validate a cron expression and preview its next run |
| `GET /api/arr-options?type=movie\|series` | Quality profiles and root folders from Radarr/Sonarr |
| `GET /api/trailer?tmdbId=&type=` | YouTube trailer key for a title |
| `GET/DELETE /api/logs` | Read / clear logs |
| `GET /api/media-image?path=` | Server-side image proxy so the Plex/Jellyfin/Emby token never reaches the browser |

## 🔒 Security Notes

- Recommendarr ships **without authentication** — it is intended to be reachable only on your local network or behind a reverse proxy with auth. Do not expose it publicly.
- Secret values are never returned to the browser in plaintext; the settings API only reports whether each secret is set (API keys are shown masked as `••••` + last 4 characters).
- Plex/Jellyfin/Emby images are loaded through the server-side `/api/media-image` proxy so access tokens stay on the server.

## 🏗 Built With
- [Next.js](https://nextjs.org/) (App Router, API routes, standalone Docker output)
- [Better-SQLite3](https://github.com/WiseLibs/better-sqlite3) (zero-config embedded DB)
- [TMDb API](https://www.themoviedb.org/) (metadata & discovery)
- [node-cron](https://github.com/node-cron/node-cron) (scheduler)
- [Docker](https://www.docker.com/) (multi-arch `linux/amd64` + `linux/arm64` images on GHCR)

## 🧪 Development & Testing

```bash
npm run dev       # dev server
npm run build     # production build
npm run lint      # eslint
npx tsc --noEmit  # typecheck
npx vitest run    # tests
```

Tests live in `tests/` and mix mocked integration tests (engine, AI recommender) with **live** TMDb tests that require a real `TMDB_API_KEY` (and `AI_API_KEY` for the AI live tests) in the environment — the same secrets are provided in CI. The GitHub Actions `Test` workflow runs typecheck + vitest on every PR and push to `main`; the `Docker` workflow builds and pushes multi-arch images on version tags.

## 🤝 Contribution
Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/panic3564/recommendarr/issues).
