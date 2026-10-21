import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { findDuplicates } from './lib/dedupe.js';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runDeduplication() {
    console.log('==================================================');
    console.log('⚡ AuraBeat Smart Deduplicator and Cleanup Engine ⚡');
    console.log('==================================================\n');

    const pgUrl = process.env.DATABASE_URL;
    const dryRun = process.env.DRY_RUN === '1';
    if (dryRun) console.log('🧪 DRY_RUN=1 — reporting duplicates only, nothing will be deleted.\n');
    let sqliteDb;
    let pgClient;

    try {
        // 1. Connect to SQLite (optional — prod hosts only have Postgres)
        const sqlitePath = path.join(__dirname, 'aurabeat.db');
        let sqliteSongs = [];
        try {
            sqliteDb = await open({
                filename: sqlitePath,
                driver: sqlite3.Database
            });
            sqliteSongs = await sqliteDb.all('SELECT * FROM songs');
            console.log(`[SQLite] Retrieved ${sqliteSongs.length} songs from local library.`);
        } catch (e) {
            console.log(`[SQLite] Local database unavailable (${e.message}) — skipping local cleanup.`);
            sqliteDb = null;
            sqliteSongs = [];
        }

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
                ssl: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false'
                    ? { rejectUnauthorized: false }
                    : { rejectUnauthorized: true },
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
                        
                        if (!dryRun) {
                            await pgClient.query('DELETE FROM songs WHERE id = $1', [duplicate.id]);
                            await pgClient.query('DELETE FROM tag_overrides WHERE song_id = $1', [duplicate.id]);
                        }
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
