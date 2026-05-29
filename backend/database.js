import pg from 'pg';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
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
                ssl: {
                    rejectUnauthorized: false
                }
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
            
            dbType = 'postgres';
            console.log('[DB] PostgreSQL tables are ready.');
        } else {
            console.log('[DB] DATABASE_URL not detected. Falling back to local SQLite...');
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
                    duration INTEGER
                )
            `);
            
            await sqliteDb.exec(`
                 CREATE TABLE IF NOT EXISTS tag_overrides (
                    song_id TEXT NOT NULL,
                    tag TEXT NOT NULL,
                    PRIMARY KEY (song_id, tag)
                )
            `);

            // Add ai_tags column if it doesn't exist for backward compatibility
            try {
                await sqliteDb.exec('ALTER TABLE songs ADD COLUMN ai_tags TEXT');
            } catch (err) {
                if (!err.message.includes('duplicate column name')) {
                    console.error('[DB] Error altering table:', err.message);
                }
            }

            dbType = 'sqlite';
            console.log('[DB] SQLite tables are ready.');
        }
    } catch (err) {
        console.error('[DB] Error initializing database:', err.message);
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
        await pool.query(
            `INSERT INTO songs (id, file_id, file_name, title, artist, album, picture, lyrics, src, duration)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT (id) DO NOTHING`,
            [id, file_id, file_name, title, artist, album, picture, lyrics, src, duration]
        );
    } else {
        if (!sqliteDb) return;
        await sqliteDb.run(
            `INSERT INTO songs (id, file_id, file_name, title, artist, album, picture, lyrics, src, duration)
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
        const res = await pool.query("SELECT * FROM songs WHERE artist = 'Unknown Artist' OR album = 'Unknown Album'");
        return res.rows;
    } else {
        if (!sqliteDb) return [];
        return await sqliteDb.all("SELECT * FROM songs WHERE artist = 'Unknown Artist' OR album = 'Unknown Album'");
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
        await sqliteDb.run(
            'UPDATE songs SET artist = ?, album = ? WHERE id = ?',
            [artist, album, id]
        );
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
        await pool.query('UPDATE songs SET ai_tags = $1 WHERE id = $2', [tags, id]);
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
    findDuplicateSong,
    deleteSong,
};