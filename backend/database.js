import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

let pool; // PostgreSQL pool
let sqliteDb; // SQLite database instance
let dbType = 'sqlite'; // 'postgres' or 'sqlite'

async function initDb() {
    try {
        const connectionString = process.env.DATABASE_URL;
        if (connectionString) {
            console.log('[DB] DATABASE_URL detected. Initializing PostgreSQL...');
            pool = new Pool({
                connectionString,
                // Supabase uses valid public TLS certificates — verify them (no MITM).
                // Set DB_SSL_REJECT_UNAUTHORIZED=false only if your host has a broken chain.
                ssl: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false'
                    ? { rejectUnauthorized: false }
                    : { rejectUnauthorized: true },
                max: 10,                  // Supabase free tier allows ~20 connections total
                idleTimeoutMillis: 30000, // close idle clients
                connectionTimeoutMillis: 5000,
            });
            pool.on('error', (err) => {
                console.error('[DB] PostgreSQL pool error (client released):', err.message);
            });

            await pool.query(`
                CREATE TABLE IF NOT EXISTS songs (
                    id TEXT PRIMARY KEY,
                    file_id TEXT,
                    file_name TEXT,
                    title TEXT,
                    artist TEXT,
                    album TEXT,
                    picture TEXT,
                    lyrics TEXT,
                    src TEXT,
                    duration INTEGER,
                    ai_tags TEXT,
                    lyrics_checked_at TEXT
                )
            `);

            await pool.query(`
                 CREATE TABLE IF NOT EXISTS tag_overrides (
                    song_id TEXT NOT NULL,
                    tag TEXT NOT NULL,
                    PRIMARY KEY (song_id, tag)
                )
            `);

            await pool.query(`
                CREATE TABLE IF NOT EXISTS sync_state (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TIMESTAMPTZ DEFAULT now()
                )
            `);

            // Functional indexes for dedupe + case-insensitive search
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_title_lower ON songs (LOWER(title))`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_artist_lower ON songs (LOWER(artist))`);
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_title_artist_duration ON songs (LOWER(title), LOWER(artist), duration)`);
            // Trigram + FTS indexes for local search (P1-13) — pg_trgm enables fuzzy match without Gemini
            await pool.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`).catch(() => {});
            await pool.query(`CREATE EXTENSION IF NOT EXISTS unaccent`).catch(() => {});
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_title_trgm ON songs USING gin (title gin_trgm_ops)`).catch(() => {});
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_artist_trgm ON songs USING gin (artist gin_trgm_ops)`).catch(() => {});
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_album_trgm ON songs USING gin (album gin_trgm_ops)`).catch(() => {});
            await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_fts ON songs USING gin (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(artist,'') || ' ' || coalesce(album,'') || ' ' || coalesce(ai_tags,'')))`).catch(() => {});

            // Unique dedupe guard (P1-2): prevents re-inserting same title+artist+duration-bucket (±3s)
            // Uses expression index; ON CONFLICT handled in app code via findDuplicateSong — index speeds check & blocks race
            await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS ux_songs_dedupe ON songs (LOWER(TRIM(title)), LOWER(TRIM(artist)), duration/3)`).catch(e => console.warn('[DB] ux_songs_dedupe skipped:', e.message));

            // Backfill lyrics_checked_at for songs that already have lyrics
            await pool.query(`UPDATE songs SET lyrics_checked_at = now()::text WHERE lyrics IS NOT NULL AND lyrics_checked_at IS NULL`);

            // S-6: migrate ai_tags from TEXT to JSONB when possible (keeps TEXT rows readable if cast fails)
            try {
                const colInfo = await pool.query(`SELECT data_type FROM information_schema.columns WHERE table_name='songs' AND column_name='ai_tags'`);
                if (colInfo.rows[0]?.data_type === 'text') {
                    await pool.query(`ALTER TABLE songs ALTER COLUMN ai_tags TYPE jsonb USING CASE WHEN ai_tags IS NULL OR ai_tags='' THEN NULL ELSE ai_tags::jsonb END`);
                    await pool.query(`CREATE INDEX IF NOT EXISTS idx_songs_ai_tags_gin ON songs USING gin (ai_tags)`).catch(()=>{});
                    console.log('[DB] Migrated ai_tags TEXT → JSONB + GIN index.');
                }
            } catch (e) { console.warn('[DB] ai_tags jsonb migration skipped:', e.message); }

            dbType = 'postgres';
            console.log('[DB] PostgreSQL tables are ready.');
        } else {
            console.log('[DB] DATABASE_URL not detected. Falling back to local SQLite...');
            // Lazy-load sqlite drivers so production installs (devDependencies omitted) still boot
            const { default: sqlite3 } = await import('sqlite3');
            const { open } = await import('sqlite');

            sqliteDb = await open({
                filename: path.join(__dirname, 'aurabeat.db'),
                driver: sqlite3.Database
            });

            await sqliteDb.exec(`
                CREATE TABLE IF NOT EXISTS songs (
                    id TEXT PRIMARY KEY,
                    file_id TEXT,
                    file_name TEXT,
                    title TEXT,
                    artist TEXT,
                    album TEXT,
                    picture TEXT,
                    lyrics TEXT,
                    src TEXT,
                    duration INTEGER,
                    ai_tags TEXT,
                    lyrics_checked_at TEXT
                )
            `);

            await sqliteDb.exec(`
                 CREATE TABLE IF NOT EXISTS tag_overrides (
                    song_id TEXT NOT NULL,
                    tag TEXT NOT NULL,
                    PRIMARY KEY (song_id, tag)
                )
            `);

            await sqliteDb.exec(`
                CREATE TABLE IF NOT EXISTS sync_state (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT DEFAULT (datetime('now'))
                )
            `);

            await sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_songs_title_lower ON songs (LOWER(title))');
            await sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_songs_artist_lower ON songs (LOWER(artist))');
            await sqliteDb.exec('CREATE INDEX IF NOT EXISTS idx_songs_title_artist_duration ON songs (LOWER(title), LOWER(artist), duration)');
            // Best-effort dedupe uniqueness for sqlite too
            await sqliteDb.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_songs_dedupe ON songs (LOWER(TRIM(title)), LOWER(TRIM(artist)), CAST(duration/3 AS INTEGER))').catch(()=>{});

            await sqliteDb.exec(`UPDATE songs SET lyrics_checked_at = datetime('now') WHERE lyrics IS NOT NULL AND lyrics_checked_at IS NULL`);

            dbType = 'sqlite';
            console.log('[DB] SQLite tables are ready.');
        }
    } catch (err) {
        console.error('[DB] Error initializing database:', err.message);
        if (!process.env.DATABASE_URL) {
            console.error('[DB] No DATABASE_URL and the SQLite driver is missing.');
            console.error('[DB] Fix: set DATABASE_URL, or run `npm install` (without --omit=dev) for local SQLite mode.');
        }
    }
}

async function songExists(id) {
    if (dbType === 'postgres') {
        if (!pool) return false;
        const res = await pool.query('SELECT id FROM songs WHERE id = $1', [id]);
        return res.rows.length > 0;
    } else {
        if (!sqliteDb) return false;
        const row = await sqliteDb.get('SELECT id FROM songs WHERE id = ?', id);
        return !!row;
    }
}

async function addSong(track) {
    const { id, file_id, file_name, title, artist, album, picture, lyrics, src, duration } = track;
    if (dbType === 'postgres') {
        if (!pool) return;
        try {
            await pool.query(
                `INSERT INTO songs (id, file_id, file_name, title, artist, album, picture, lyrics, src, duration)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                 ON CONFLICT (id) DO NOTHING`,
                [id, file_id, file_name, title, artist, album, picture, lyrics, src, duration]
            );
        } catch (e) {
            // ux_songs_dedupe race (two syncs inserting the same track) — treat as already present
            if (e.code === '23505') {
                console.log(`[DB] Skipped duplicate insert for "${title}" (dedupe guard).`);
                return;
            }
            throw e;
        }
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run(
            `INSERT OR IGNORE INTO songs (id, file_id, file_name, title, artist, album, picture, lyrics, src, duration)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, file_id, file_name, title, artist, album, picture, lyrics, src, duration]
        );
    }
}

async function getAllSongs() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        const res = await pool.query('SELECT * FROM songs');
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all('SELECT * FROM songs');
    }
}

// Slim projection for list views — omits heavy base64 picture + lyrics columns
async function getAllSongsLite() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        // Covers are served as URLs (browser-cacheable) instead of inline base64 —
        // drops the list payload from ~15 MB to a few hundred KB.
        const res = await pool.query(`
            SELECT id, file_id, file_name, title, artist, album, src, duration,
                   CASE WHEN picture IS NOT NULL AND picture <> '' THEN '/api/telegram/cover/' || id ELSE NULL END AS picture,
                   (ai_tags IS NOT NULL) AS has_tags
            FROM songs
            ORDER BY title`);
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all(`
            SELECT id, file_id, file_name, title, artist, album, src, duration,
                   CASE WHEN picture IS NOT NULL AND picture <> '' THEN '/api/telegram/cover/' || id ELSE NULL END AS picture,
                   (ai_tags IS NOT NULL) AS has_tags
            FROM songs
            ORDER BY title`);
    }
}

// Raw cover payload for the image endpoint (base64 data URI or external URL)
async function getSongCover(id) {
    if (dbType === 'postgres') {
        if (!pool) return null;
        const res = await pool.query('SELECT picture FROM songs WHERE id = $1', [id]);
        return res.rows[0]?.picture || null;
    } else {
        if (!sqliteDb) return null;
        const row = await sqliteDb.get('SELECT picture FROM songs WHERE id = ?', id);
        return row?.picture || null;
    }
}

async function getSongById(id) {
    if (dbType === 'postgres') {
        if (!pool) return null;
        const res = await pool.query('SELECT * FROM songs WHERE id = $1', [id]);
        return res.rows[0] || null;
    } else {
        if (!sqliteDb) return null;
        return await sqliteDb.get('SELECT * FROM songs WHERE id = ?', id);
    }
}

async function getUnknownSongs() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        const res = await pool.query("SELECT * FROM songs WHERE LOWER(TRIM(artist)) = 'unknown artist' OR LOWER(TRIM(album)) = 'unknown album'");
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all("SELECT * FROM songs WHERE LOWER(TRIM(artist)) = 'unknown artist' OR LOWER(TRIM(album)) = 'unknown album'");
    }
}

async function updateSongMetadata(id, artist, album) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query(
            'UPDATE songs SET artist = $1, album = $2 WHERE id = $3',
            [artist, album, id]
        );
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('UPDATE songs SET artist = ?, album = ? WHERE id = ?', [artist, album, id]);
    }
}

async function getUntaggedSongs() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        const res = await pool.query("SELECT * FROM songs WHERE ai_tags IS NULL");
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all("SELECT * FROM songs WHERE ai_tags IS NULL");
    }
}

async function updateSongTags(id, tags) {
    if (dbType === 'postgres') {
        if (!pool) return;
        // ai_tags is JSONB in Postgres (S-6 migration) — cast the incoming JSON string
        await pool.query('UPDATE songs SET ai_tags = $1::jsonb WHERE id = $2', [tags, id]);
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('UPDATE songs SET ai_tags = ? WHERE id = ?', [tags, id]);
    }
}

async function resetAllAiTags() {
    if (dbType === 'postgres') {
        if (!pool) return;
        console.log('[DB] Resetting all AI tags in the database.');
        await pool.query('DELETE FROM tag_overrides');
        return await pool.query('UPDATE songs SET ai_tags = NULL');
    } else {
        if (!sqliteDb) return;
        console.log('[DB] Resetting all AI tags in the database.');
        await sqliteDb.run('DELETE FROM tag_overrides');
        return await sqliteDb.run('UPDATE songs SET ai_tags = NULL');
    }
}

async function addTagOverride(song_id, tag) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query(
            'INSERT INTO tag_overrides (song_id, tag) VALUES ($1, $2) ON CONFLICT (song_id, tag) DO NOTHING',
            [song_id, tag]
        );
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('INSERT OR IGNORE INTO tag_overrides (song_id, tag) VALUES (?, ?)', [song_id, tag]);
    }
    console.log(`[DB] Added override for song ${song_id}, tag "${tag}"`);
}

async function getAllOverrides() {
    if (dbType === 'postgres') {
        if (!pool) return new Map();
        const res = await pool.query('SELECT * FROM tag_overrides');
        const overrides = new Map();
        for (const row of res.rows) {
            if (!overrides.has(row.song_id)) {
                overrides.set(row.song_id, new Set());
            }
            overrides.get(row.song_id).add(row.tag.toLowerCase());
        }
        return overrides;
    } else {
        if (!sqliteDb) return new Map();
        const rows = await sqliteDb.all('SELECT * FROM tag_overrides');
        const overrides = new Map();
        for (const row of rows) {
            if (!overrides.has(row.song_id)) {
                overrides.set(row.song_id, new Set());
            }
            overrides.get(row.song_id).add(row.tag.toLowerCase());
        }
    }
}

async function findDuplicateSong(title, artist, duration) {
    if (!title || title === 'Unknown Title') return null;
    const cleanTitle = title.trim().toLowerCase();
    const cleanArtist = (artist || 'Unknown Artist').trim().toLowerCase();
    const durationNum = parseInt(duration, 10);

    if (isNaN(durationNum)) return null;

    if (dbType === 'postgres') {
        if (!pool) return null;
        const res = await pool.query(
            `SELECT id FROM songs
             WHERE LOWER(title) = $1
               AND LOWER(artist) = $2
               AND ABS(duration - $3) <= 3
             LIMIT 1`,
            [cleanTitle, cleanArtist, durationNum]
        );
        return res.rows[0]?.id || null;
    } else {
        if (!sqliteDb) return null;
        const row = await sqliteDb.get(
            `SELECT id FROM songs
             WHERE LOWER(title) = ?
               AND LOWER(artist) = ?
               AND ABS(duration - ?) <= 3
             LIMIT 1`,
            [cleanTitle, cleanArtist, durationNum]
        );
        return row?.id || null;
    }
}

async function deleteSong(id) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query('DELETE FROM songs WHERE id = $1', [id]);
        await pool.query('DELETE FROM tag_overrides WHERE song_id = $1', [id]);
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('DELETE FROM songs WHERE id = ?', id);
        await sqliteDb.run('DELETE FROM tag_overrides WHERE song_id = ?', id);
    }
}

// === Persistent key/value state (Telegram sync offset, task progress) ===

async function getState(key) {
    if (dbType === 'postgres') {
        if (!pool) return null;
        const res = await pool.query('SELECT value FROM sync_state WHERE key = $1', [key]);
        return res.rows[0]?.value ?? null;
    } else {
        if (!sqliteDb) return null;
        const row = await sqliteDb.get('SELECT value FROM sync_state WHERE key = ?', key);
        return row?.value ?? null;
    }
}

async function setState(key, value) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query(
            'INSERT INTO sync_state (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()',
            [key, value]
        );
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run(
            `INSERT INTO sync_state (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
            [key, value]
        );
    }
}

// === Lyrics lookup negative-cache (avoid re-querying LRCLIB every sync) ===

async function getSongsWithoutLyrics() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        const res = await pool.query(
            `SELECT * FROM songs
             WHERE (lyrics IS NULL OR lyrics = '')
               AND (lyrics_checked_at IS NULL OR lyrics_checked_at < datetime('now', '-7 days')::text)`
        );
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all(
            `SELECT * FROM songs
             WHERE (lyrics IS NULL OR lyrics = '')
               AND (lyrics_checked_at IS NULL OR lyrics_checked_at < datetime('now', '-7 days'))`
        );
    }
}

async function markLyricsChecked(id) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query('UPDATE songs SET lyrics_checked_at = now()::text WHERE id = $1', [id]);
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run(`UPDATE songs SET lyrics_checked_at = datetime('now') WHERE id = ?`, [id]);
    }
}

// === Local search (P1-13: FTS + trigram, zero Gemini cost) ===
async function localSearch(query, limit = 50) {
    const q = (query || '').trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const words = q.split(/\s+/).filter(Boolean);
    if (dbType === 'postgres') {
        if (!pool) return [];
        try {
            // websearch_to_tsquery safely accepts arbitrary user input (quotes/phrases/OR/-)
            const tsQuery = q.replace(/[^\p{L}\p{N}\s'\-]+/gu, ' ').trim() || q;
            const res = await pool.query(
                `SELECT id, file_id, file_name, title, artist, album, src, duration, ai_tags,
                        CASE WHEN picture IS NOT NULL AND picture <> '' THEN '/api/telegram/cover/' || id ELSE NULL END AS picture,
                        ts_rank(to_tsvector('english', coalesce(title,'') || ' ' || coalesce(artist,'') || ' ' || coalesce(album,'') || ' ' || coalesce(ai_tags::text,'')), websearch_to_tsquery('english', $1)) AS rank,
                        greatest(similarity(LOWER(title), $2), similarity(LOWER(artist), $2), similarity(LOWER(album), $2)) AS sim
                 FROM songs
                 WHERE to_tsvector('english', coalesce(title,'') || ' ' || coalesce(artist,'') || ' ' || coalesce(album,'') || ' ' || coalesce(ai_tags::text,'')) @@ websearch_to_tsquery('english', $1)
                    OR LOWER(title) LIKE '%' || $2 || '%'
                    OR LOWER(artist) LIKE '%' || $2 || '%'
                    OR LOWER(ai_tags::text) LIKE '%' || $2 || '%'
                    OR similarity(LOWER(title), $2) > 0.3
                    OR similarity(LOWER(artist), $2) > 0.3
                 ORDER BY (rank + coalesce(sim,0)) DESC, title
                 LIMIT $3`, [tsQuery, q, limit]);
            return res.rows;
        } catch (e) {
            // Fallback: simple LIKE search (pg_trgm not installed or query parse error)
            const res = await pool.query(
                `SELECT id, file_id, file_name, title, artist, album, src, duration, ai_tags,
                        CASE WHEN picture IS NOT NULL AND picture <> '' THEN '/api/telegram/cover/' || id ELSE NULL END AS picture
                 FROM songs
                 WHERE LOWER(title) LIKE '%' || $1 || '%' OR LOWER(artist) LIKE '%' || $1 || '%'
                    OR LOWER(album) LIKE '%' || $1 || '%' OR LOWER(coalesce(ai_tags::text,'')) LIKE '%' || $1 || '%'
                 LIMIT $2`, [q, limit]);
            return res.rows;
        }
    } else {
        if (!sqliteDb) return [];
        const likeClause = words.map(() => `(LOWER(title) LIKE '%' || ? || '%' OR LOWER(artist) LIKE '%' || ? || '%' OR LOWER(ai_tags) LIKE '%' || ? || '%')`).join(' AND ');
        const params = [];
        for (const w of words) params.push(w, w, w);
        params.push(limit);
        return await sqliteDb.all(
            `SELECT id, file_id, file_name, title, artist, album, src, duration, ai_tags,
                    CASE WHEN picture IS NOT NULL AND picture <> '' THEN '/api/telegram/cover/' || id ELSE NULL END AS picture
             FROM songs WHERE ${likeClause} LIMIT ?`, params);
    }
}

// Songs missing lyrics OR cover (P1-11 curation queue)
async function getSongsMissingCover() {
    if (dbType === 'postgres') {
        if (!pool) return [];
        const res = await pool.query(`SELECT * FROM songs WHERE picture IS NULL OR picture = ''`);
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all(`SELECT * FROM songs WHERE picture IS NULL OR picture = ''`);
    }
}

async function updateSongCover(id, picture) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query('UPDATE songs SET picture = $1 WHERE id = $2', [picture, id]);
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('UPDATE songs SET picture = ? WHERE id = ?', [picture, id]);
    }
}

async function countSongs() {
    if (dbType === 'postgres') {
        if (!pool) return 0;
        const res = await pool.query('SELECT count(*)::int AS c FROM songs');
        return res.rows[0].c;
    } else {
        if (!sqliteDb) return 0;
        const row = await sqliteDb.get('SELECT count(*) AS c FROM songs');
        return row.c;
    }
}

async function updateLyrics(id, lyrics) {
    if (dbType === 'postgres') {
        if (!pool) return;
        await pool.query('UPDATE songs SET lyrics = $1, lyrics_checked_at = now()::text WHERE id = $2', [lyrics, id]);
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run('UPDATE songs SET lyrics = ?, lyrics_checked_at = datetime(\'now\') WHERE id = ?', [lyrics, id]);
    }
}

async function closeDb() {
    if (pool) {
        try {
            await pool.end();
            console.log('[DB] PostgreSQL pool closed.');
        } catch (e) {
            console.error('[DB] Error closing pool:', e.message);
        }
    }
    if (sqliteDb) {
        try {
            await sqliteDb.close();
            console.log('[DB] SQLite database closed.');
        } catch (e) {
            console.error('[DB] Error closing SQLite:', e.message);
        }
    }
}

export default {
    initDb,
    songExists,
    addSong,
    getAllSongs,
    getAllSongsLite,
    getSongCover,
    getSongById,
    getUnknownSongs,
    updateSongMetadata,
    getUntaggedSongs,
    updateSongTags,
    resetAllAiTags,
    addTagOverride,
    getAllOverrides,
    findDuplicateSong,
    deleteSong,
    getState,
    setState,
    getSongsWithoutLyrics,
    getSongsMissingCover,
    updateSongCover,
    updateLyrics,
    countSongs,
    localSearch,
    markLyricsChecked,
    closeDb,
};
