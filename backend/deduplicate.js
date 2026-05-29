import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const norm = (str) => (str || '').trim().toLowerCase();

/**
 * Smart deduplication algorithm.
 * Groups songs by title and artist, and sub-groups them by duration (tolerance of 3 seconds).
 * Within each duplicate group, it chooses the "best" song to keep based on metadata completeness.
 */
function findDuplicates(songs) {
    const groups = {};
    const toKeep = new Set();
    const toDelete = [];

    // Group songs by title & artist
    for (const song of songs) {
        const titleKey = norm(song.title);
        const artistKey = norm(song.artist);
        const key = `${artistKey} - ${titleKey}`;
        if (!groups[key]) {
            groups[key] = [];
        }
        groups[key].push(song);
    }

    // Identify duplicates based on duration tolerance within each title/artist group
    for (const [key, groupSongs] of Object.entries(groups)) {
        if (groupSongs.length <= 1) {
            groupSongs.forEach(s => toKeep.add(s.id));
            continue;
        }

        // Sub-group by duration (within 3 seconds)
        const subgroups = [];
        for (const song of groupSongs) {
            let matchedSubgroup = null;
            for (const sg of subgroups) {
                // If the song is within 3s duration of the first item in the subgroup, it's a match
                if (Math.abs(sg[0].duration - song.duration) <= 3) {
                    matchedSubgroup = sg;
                    break;
                }
            }
            if (matchedSubgroup) {
                matchedSubgroup.push(song);
            } else {
                subgroups.push([song]);
            }
        }

        // Process each subgroup of duplicates
        for (const sg of subgroups) {
            if (sg.length === 1) {
                toKeep.add(sg[0].id);
                continue;
            }

            // Score each song to find the "best" one to keep
            // Prioritize: AI tags (1000 pts) > Lyrics (100 pts) > Cover Image (10 pts)
            const scoredSongs = sg.map(song => {
                let score = 0;
                if (song.ai_tags) score += 1000;
                if (song.lyrics && song.lyrics.trim().length > 0) score += 100;
                if (song.picture && song.picture.trim().length > 0) score += 10;
                return { song, score };
            });

            // Sort descending by score, then keep the highest-scoring song
            scoredSongs.sort((a, b) => b.score - a.score);
            const survivor = scoredSongs[0].song;
            toKeep.add(survivor.id);

            // Add the others to the deletion list
            for (let i = 1; i < scoredSongs.length; i++) {
                toDelete.push({
                    duplicate: scoredSongs[i].song,
                    survivor: survivor
                });
            }
        }
    }

    return { toDelete, totalUnique: toKeep.size };
}

async function runDeduplication() {
    console.log('==================================================');
    console.log('⚡ AuraBeat Smart Deduplicator and Cleanup Engine ⚡');
    console.log('==================================================\n');

    const pgUrl = process.env.DATABASE_URL;
    let sqliteDb;
    let pgClient;

    try {
        // 1. Connect to SQLite
        const sqlitePath = path.join(__dirname, 'aurabeat.db');
        console.log('[SQLite] Opening local database...');
        sqliteDb = await open({
            filename: sqlitePath,
            driver: sqlite3.Database
        });

        // Fetch local songs
        const sqliteSongs = await sqliteDb.all('SELECT * FROM songs');
        console.log(`[SQLite] Retrieved ${sqliteSongs.length} songs from local library.`);

        if (sqliteSongs.length > 0) {
            const { toDelete, totalUnique } = findDuplicates(sqliteSongs);
            if (toDelete.length > 0) {
                console.log(`[SQLite] Found ${toDelete.length} duplicates. Running cleanup...`);
                for (const item of toDelete) {
                    const { duplicate, survivor } = item;
                    console.log(`  - Deleting duplicate: "${duplicate.title}" by "${duplicate.artist}" (ID: ${duplicate.id.substring(0, 12)}...)`);
                    console.log(`    Keeping survivor: "${survivor.title}" by "${survivor.artist}" (ID: ${survivor.id.substring(0, 12)}...)`);
                    
                    // Delete song and overrides
                    await sqliteDb.run('DELETE FROM songs WHERE id = ?', duplicate.id);
                    await sqliteDb.run('DELETE FROM tag_overrides WHERE song_id = ?', duplicate.id);
                }
                console.log(`🎉 [SQLite] Database cleaned! Total unique songs remaining: ${totalUnique}\n`);
            } else {
                console.log('🎉 [SQLite] Your local database is already 100% free of duplicates!\n');
            }
        }

        // 2. Connect to PostgreSQL if available
        if (pgUrl) {
            console.log('[PostgreSQL] DATABASE_URL detected. Connecting to cloud Supabase...');
            pgClient = new Client({
                connectionString: pgUrl,
                ssl: {
                    rejectUnauthorized: false
                }
            });
            await pgClient.connect();
            console.log('[PostgreSQL] Connected successfully.');

            // Fetch remote songs
            const pgResult = await pgClient.query('SELECT * FROM songs');
            const pgSongs = pgResult.rows;
            console.log(`[PostgreSQL] Retrieved ${pgSongs.length} songs from cloud library.`);

            if (pgSongs.length > 0) {
                const { toDelete, totalUnique } = findDuplicates(pgSongs);
                if (toDelete.length > 0) {
                    console.log(`[PostgreSQL] Found ${toDelete.length} duplicates in cloud database. Running cleanup...`);
                    for (const item of toDelete) {
                        const { duplicate, survivor } = item;
                        console.log(`  - Deleting cloud duplicate: "${duplicate.title}" by "${duplicate.artist}" (ID: ${duplicate.id.substring(0, 12)}...)`);
                        
                        await pgClient.query('DELETE FROM songs WHERE id = $1', [duplicate.id]);
                        await pgClient.query('DELETE FROM tag_overrides WHERE song_id = $1', [duplicate.id]);
                    }
                    console.log(`🎉 [PostgreSQL] Cloud Database cleaned! Total unique songs remaining: ${totalUnique}\n`);
                } else {
                    console.log('🎉 [PostgreSQL] Your cloud database is already 100% free of duplicates!\n');
                }
            }
        } else {
            console.log('[PostgreSQL] DATABASE_URL is not set in .env. Skipping cloud deduplication.');
        }

        console.log('==================================================');
        console.log('🎉 DEDUPLICATION TASK COMPLETE!');
        console.log('==================================================');

    } catch (err) {
        console.error('Critical error during deduplication:', err);
    } finally {
        if (sqliteDb) await sqliteDb.close();
        if (pgClient) await pgClient.end();
    }
}

runDeduplication();
