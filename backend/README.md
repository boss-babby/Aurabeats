# AuraBeat Backend Proxy

Express backend that bridges the AuraBeat app to Telegram (music archive), Postgres/Supabase
(metadata cache) and Gemini (AI features). It also serves the admin panel at `/admin`.

---

## Quick start (local)

```bash
cd backend
cp ../.env.example .env      # fill in the values
npm install                  # adds sqlite dev deps for local mode
npm start                    # http://localhost:3001
```

Production installs should use `npm install --omit=dev` (SQLite is a dev dependency).

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | yes | Bot API token (bot must be channel admin) |
| `TELEGRAM_CHANNEL_ID` | yes | `@channel` or numeric id |
| `DATABASE_URL` | prod | Supabase Postgres. Use the **pooler** (port 6543, `?pgbouncer=true`). Without it the app falls back to local SQLite |
| `API_KEY` | for AI | Gemini API key — **server only**, never in the frontend bundle |
| `ADMIN_PASSWORD` | yes | Admin panel password (also used as a fallback signing secret) |
| `CORS_ORIGINS` | yes | Comma-separated frontend origins, e.g. `https://app.example.com,http://localhost:5173` |
| `STREAM_SIGNING_SECRET` | recommended | HMAC secret for signed stream URLs (falls back to `ADMIN_PASSWORD`) |
| `CLOUDFLARE_WORKER_URL` | recommended | Worker that proxies Telegram downloads, keeps the audio off the app server |
| `CRON_SECRET` | if using cron | Shared secret for `POST /api/cron/sync`. Without it the endpoint is **disabled** |
| `DISABLE_INTERNAL_SCHEDULER` | optional | `1` → no in-process sync timer (use with an external cron) |
| `SYNC_INTERVAL_MIN` | optional | In-process sync cadence, default `5` minutes |
| `SKIP_BOOT_SYNC` | optional | `1` → don't sync on boot |
| `DB_SSL_REJECT_UNAUTHORIZED` | optional | `false` only if your host has a broken CA chain |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_STORAGE_BUCKET` | optional | Store cover art in Supabase Storage instead of base64 in the DB |

Never commit real values — `.env*` is gitignored; only `.env.example` is tracked.

---

## Data flow

1. `POST /api/cron/sync` (or the internal timer, or the admin panel) calls `syncWithTelegram()`.
2. `getUpdates` is polled from the persisted offset (`sync_state.tg_offset`) — history is never replayed.
3. New posts are deduplicated by `file_id`, then by `title + artist + duration ±3s`
   (a unique index `ux_songs_dedupe` backs this up).
4. The first 3 MB of the file is downloaded to read ID3 tags; the cover is resized with `sharp`
   (and uploaded to Supabase Storage when configured).
5. Lyrics come from LRCLIB (synced LRC preferred) with an embedded-ID3 fallback; misses are
   negative-cached for 7 days via `lyrics_checked_at`.
6. Audio is **never** stored — `/api/telegram/stream` proxies it from Telegram on demand.

---

## API surface

Public (rate-limited):

- `GET /healthz` — liveness + DB probe
- `GET /api/telegram/files?lite=1&limit=&offset=` — library list (cover URLs, no lyrics)
- `GET /api/telegram/songs/:id` — full row (lyrics + picture)
- `GET /api/telegram/cover/:id` — cover image, `immutable` cache headers
- `GET /api/telegram/stream?file_id=…&token=…` — signed audio stream
- `POST /api/telegram/stream-token` — issue a signed stream URL (default 1 h)
- `POST /api/search` — free local search (Postgres FTS + trigram), no Gemini cost
- `POST /api/ai/search` — AI tag search; falls back to local search when Gemini fails
- `POST /api/ai/recommendations` — local scoring over cached tags
- `POST /api/ai/generate-image`, `POST /api/ai/analyze-lyrics` — Gemini proxied server-side
- `POST /api/ai/feedback/remove-tag` — user tag feedback

Admin (Bearer token from `POST /api/admin/login`):

- `GET /api/admin/system/status`, `POST …/trigger-tasks`, `POST …/trigger-retag`
- `POST /api/admin/song/delete`
- `GET /api/admin/curation/queue` — songs missing lyrics / cover art
- `POST /api/admin/curation/retry-lyrics` — LRCLIB retry (single song or batch)
- `POST /api/admin/curation/set-lyrics`, `POST /api/admin/curation/set-cover`
- `GET /api/admin/dead-letter`, `POST /api/admin/dead-letter/retry` — failed AI tagging retries
- `POST /api/admin/logout`

Cron: `POST /api/cron/sync` with header `x-cron-secret: $CRON_SECRET`.

---

## Scripts

```bash
npm start          # run the server
npm test           # node:test unit tests (dedupe, scoring, title normalisation, stream tokens)
npm run deduplicate # clean duplicates (set DRY_RUN=1 to preview)
npm run sync-lyrics # backfill missing lyrics from LRCLIB
```

## Database

Schema is created idempotently at boot (`database.js`) and mirrored in Supabase migrations:

- `songs` — `ai_tags` is `jsonb`, `lyrics_checked_at` caches LRCLIB misses
- `tag_overrides` — user "remove tag" feedback
- `sync_state` — Telegram offset, task progress, AI dead-letter list

Indexes: case-insensitive title/artist, `(title, artist, duration)`, trigram + FTS for search,
GIN on `ai_tags`, and the unique dedupe guard.
