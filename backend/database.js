import pg from 'pg';
const { Pool } = pg;

let pool;

async function initDb() {
    try {
        const connectionString = process.env.DATABASE_URL;
        if (!connectionString) {
            console.error('[DB] Error: DATABASE_URL environment variable is missing.');
            return;
        }

        pool = new Pool({
            connectionString,
            ssl: {
                rejectUnauthorized: false
            }
        });

        console.log('[DB] Connecting to the PostgreSQL database...');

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
                ai_tags TEXT
            )
        `);
        
        await pool.query(`
             CREATE TABLE IF NOT EXISTS tag_overrides (
                song_id TEXT NOT NULL,
                tag TEXT NOT NULL,
                PRIMARY KEY (song_id, tag)
            )
        `);
        
        console.log('[DB] Database tables are ready.');

    } catch (err) {
        console.error('[DB] Error initializing database:', err.message);
    }
}

async function songExists(id) {
    if (!pool) return false;
    const res = await pool.query('SELECT id FROM songs WHERE id = $1', [id]);
    return res.rows.length > 0;
}

async function addSong(track) {
    if (!pool) return;
    const { id, file_id, file_name, title, artist, album, picture, lyrics, src, duration } = track;
    await pool.query(
        `INSERT INTO songs (id, file_id, file_name, title, artist, album, picture, lyrics, src, duration)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [id, file_id, file_name, title, artist, album, picture, lyrics, src, duration]
    );
}

async function getAllSongs() {
    if (!pool) return [];
    const res = await pool.query('SELECT * FROM songs');
    return res.rows;
}

async function getSongById(id) {
    if (!pool) return null;
    const res = await pool.query('SELECT * FROM songs WHERE id = $1', [id]);
    return res.rows[0] || null;
}

async function getUnknownSongs() {
    if (!pool) return [];
    const res = await pool.query("SELECT * FROM songs WHERE artist = 'Unknown Artist' OR album = 'Unknown Album'");
    return res.rows;
}

async function updateSongMetadata(id, artist, album) {
    if (!pool) return;
    await pool.query(
        'UPDATE songs SET artist = $1, album = $2 WHERE id = $3',
        [artist, album, id]
    );
}

async function getUntaggedSongs() {
    if (!pool) return [];
    const res = await pool.query("SELECT * FROM songs WHERE ai_tags IS NULL");
    return res.rows;
}

async function updateSongTags(id, tags) {
    if (!pool) return;
    await pool.query('UPDATE songs SET ai_tags = $1 WHERE id = $2', [tags, id]);
}

async function resetAllAiTags() {
    if (!pool) return;
    console.log('[DB] Resetting all AI tags in the database.');
    await pool.query('DELETE FROM tag_overrides');
    return await pool.query('UPDATE songs SET ai_tags = NULL');
}

async function addTagOverride(song_id, tag) {
    if (!pool) return;
    await pool.query(
        'INSERT INTO tag_overrides (song_id, tag) VALUES ($1, $2) ON CONFLICT (song_id, tag) DO NOTHING',
        [song_id, tag]
    );
    console.log(`[DB] Added override for song ${song_id}, tag "${tag}"`);
}

async function getAllOverrides() {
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
}

export default {
    initDb,
    songExists,
    addSong,
    getAllSongs,
    getSongById,
    getUnknownSongs,
    updateSongMetadata,
    getUntaggedSongs,
    updateSongTags,
    resetAllAiTags,
    addTagOverride,
    getAllOverrides,
};