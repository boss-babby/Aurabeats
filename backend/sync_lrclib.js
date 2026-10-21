import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';
import 'dotenv/config';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchLyricsFromLrclib(title, artist, album, duration) {
    const userAgent = "AuraBeatMusicPlayer/2.0.0 (https://github.com/boss-babby/Aurabeats)";
    const cleanTitle = (title || '').replace(/\(Official.*?\)/i, '').replace(/\[Official.*?\]/i, '').trim();
    const cleanArtist = (artist || '').trim();
    const cleanAlbum = (album || '').trim();
    const durSec = Math.round(duration || 0);

    if (!cleanTitle || cleanTitle.toLowerCase() === 'unknown title') return null;

    // Try 1: Direct exact match (/api/get)
    try {
        let url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;
        if (cleanAlbum && !cleanAlbum.toLowerCase().includes('unknown')) {
            url += `&album_name=${encodeURIComponent(cleanAlbum)}`;
        }
        if (durSec > 0) {
            url += `&duration=${durSec}`;
        }

        const res = await fetch(url, { headers: { 'User-Agent': userAgent } });
        if (res.ok) {
            const data = await res.json();
            if (data.syncedLyrics || data.plainLyrics) {
                return data.syncedLyrics || data.plainLyrics;
            }
        }
    } catch (e) {
        // Silently skip log to prevent clutter
    }

    // Try 2: General search fallback (/api/search)
    try {
        const searchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;
        const res = await fetch(searchUrl, { headers: { 'User-Agent': userAgent } });
        if (res.ok) {
            const results = await res.json();
            if (results && results.length > 0) {
                const artistFiltered = results.filter(r => 
                    r.artistName.toLowerCase().includes(cleanArtist.toLowerCase()) ||
                    cleanArtist.toLowerCase().includes(r.artistName.toLowerCase())
                );
                
                const candidateList = artistFiltered.length > 0 ? artistFiltered : results;

                const scoredCandidates = candidateList.map(c => {
                    let score = 0;
                    if (c.syncedLyrics && c.syncedLyrics.trim().length > 0) score += 1000;
                    if (durSec > 0 && c.duration) {
                        const diff = Math.abs(c.duration - durSec);
                        if (diff <= 3) score += 500;
                        else if (diff <= 10) score += 200;
                        else if (diff <= 25) score += 50;
                    }
                    return { candidate: c, score };
                });

                scoredCandidates.sort((a, b) => b.score - a.score);
                const bestCandidate = scoredCandidates[0].candidate;
                return bestCandidate.syncedLyrics || bestCandidate.plainLyrics || null;
            }
        }
    } catch (e) {
        // Silently skip log
    }

    return null;
}

async function syncLrclib() {
    console.log('==================================================');
    console.log('⚡ AuraBeat LRCLIB Synced Lyrics Enhancer ⚡');
    console.log('==================================================\n');

    const pgUrl = process.env.DATABASE_URL;
    let sqliteDb;
    let pgClient;

    try {
        // 1. Open local SQLite if it exists (prod hosts only have Postgres)
        let songs = [];
        try {
            const sqlitePath = path.join(__dirname, 'aurabeat.db');
            sqliteDb = await open({ filename: sqlitePath, driver: sqlite3.Database });
            songs = await sqliteDb.all('SELECT id, title, artist, album, duration, lyrics FROM songs');
            console.log(`[SQLite] Retrieved ${songs.length} tracks.`);
        } catch (e) {
            console.log(`[SQLite] Local database unavailable (${e.message}) — using Postgres only.`);
            sqliteDb = null;
        }

        // 2. Open cloud PostgreSQL if configured
        if (pgUrl) {
            console.log('[PostgreSQL] DATABASE_URL detected. Connecting to cloud database...');
            pgClient = new Client({
                connectionString: pgUrl,
                ssl: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false'
                    ? { rejectUnauthorized: false }
                    : { rejectUnauthorized: true },
            });
            await pgClient.connect();
            console.log('[PostgreSQL] Connected successfully!');
            if (songs.length === 0) {
                const res = await pgClient.query('SELECT id, title, artist, album, duration, lyrics FROM songs');
                songs = res.rows;
                console.log(`[PostgreSQL] Retrieved ${songs.length} tracks.`);
            }
        }

        if (songs.length === 0) {
            console.log('No tracks found in any database — nothing to do.');
            return;
        }
        console.log(`[Database] ${songs.length} total tracks.`);

        // Filter for tracks that need a lyrics sync/upgrade (either missing completely or doesn't have [ timestamps)
        const tracksToUpgrade = songs.filter(s => !s.lyrics || !s.lyrics.includes('['));
        console.log(`[Database] Found ${tracksToUpgrade.length} songs that need a synced lyrics upgrade.`);

        if (tracksToUpgrade.length === 0) {
            console.log('🎉 All tracks already have synchronized scrolling lyrics in the database!');
            return;
        }

        console.log('\nStarting lyrics resolution loop...');
        console.log('A 600ms delay is added between requests to respect LRCLIB public servers.');
        console.log('==================================================\n');

        let syncedCount = 0;
        let plainCount = 0;
        let notFoundCount = 0;
        let index = 0;

        for (const track of tracksToUpgrade) {
            index++;
            console.log(`[${index}/${tracksToUpgrade.length}] Resolving: "${track.title}" by "${track.artist}" (${track.duration}s)...`);

            try {
                const lyrics = await fetchLyricsFromLrclib(track.title, track.artist, track.album, track.duration);

                if (lyrics) {
                    const isSynced = lyrics.includes('[');
                    
                    // Save to SQLite when available
                    if (sqliteDb) {
                        await sqliteDb.run('UPDATE songs SET lyrics = ?, lyrics_checked_at = datetime(\'now\') WHERE id = ?', [lyrics, track.id]);
                    }

                    // Save to PostgreSQL if available
                    if (pgClient) {
                        await pgClient.query('UPDATE songs SET lyrics = $1, lyrics_checked_at = now()::text WHERE id = $2', [lyrics, track.id]);
                    }

                    if (isSynced) {
                        syncedCount++;
                        console.log(`  - 🟢 SUCCESS: Cached TIME-SYNCED Scrolling Lyrics!`);
                    } else {
                        plainCount++;
                        console.log(`  - 🟡 SUCCESS: Synced lyrics unavailable. Cached plain lyrics.`);
                    }
                } else {
                    notFoundCount++;
                    console.log(`  - ❌ INFO: No matching lyrics found on LRCLIB.`);
                    
                    // Negative-cache the miss instead of writing an empty string
                    if (sqliteDb) {
                        await sqliteDb.run("UPDATE songs SET lyrics_checked_at = datetime('now') WHERE id = ?", [track.id]);
                    }
                    if (pgClient) {
                        await pgClient.query('UPDATE songs SET lyrics_checked_at = now()::text WHERE id = $1', [track.id]);
                    }
                }
            } catch (err) {
                console.error(`  - 💥 ERROR processing track "${track.title}":`, err.message);
            }

            // Respectful sleep cooldown
            await sleep(600);
        }

        console.log('\n==================================================');
        console.log(`🎉 RETROACTIVE SYNC WORK COMPLETE!`);
        console.log(`- Synced Scrolling Lyrics (LRC) Added: ${syncedCount}`);
        console.log(`- Plain Lyrics Added: ${plainCount}`);
        console.log(`- Not Found / Skipped: ${notFoundCount}`);
        console.log('==================================================');

    } catch (err) {
        console.error('Critical failure during lyrics sync:', err);
    } finally {
        if (sqliteDb) await sqliteDb.close();
        if (pgClient) await pgClient.end();
    }
}

syncLrclib();
