

import express from 'express';
import fetch from 'node-fetch';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import 'dotenv/config';
import NodeID3 from 'node-id3';
import sharp from 'sharp';
import db from './database.js';
import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { fetchMusicBrainzMetadata } from './musicbrainz.js';
import { signStreamToken, streamAuthMiddleware } from './streamAuth.js';
import { uploadCover } from './storage.js';
import { scoreBySearchTags, scoreRelatedTracks, scoreByTasteProfile } from './lib/recommend.js';
import { normalizeTitleForSearch } from './lib/normalize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// === Security & Middleware ===
// CORS: whitelist explicit frontend origins instead of '*'.
// CORS_ORIGINS is a comma-separated list, e.g. "https://app.example.com,http://localhost:5173"
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no Origin (curl, server-to-server, same-network)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        callback(null, false); // no ACAO header -> browser blocks it
    },
}));

app.use(helmet());
app.use(compression());
app.use(express.json({ limit: '1mb' }));

// Rate limiters (sliding window, in-memory — swap for Redis-backed store if multi-instance)
const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60, // 60 AI-assisted requests / 15 min / IP — protects Gemini budget
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10, // brute-force protection on admin login
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many login attempts. Please try again later.' },
});

const streamLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many stream requests.' },
});

// Serve admin panel assets with correct MIME types
app.get('/admin.tsx', (req, res) => {
    try {
        const filePath = path.join(__dirname, 'admin.tsx');
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        res.type('application/javascript; charset=utf-8');
        res.send(fileContent);
    } catch (error) {
        console.error("Error serving admin.tsx:", error);
        res.status(500).send("Could not serve admin script.");
    }
});

// Silence favicon requests to prevent 404 errors
app.get('/favicon.ico', (req, res) => res.status(204).send());


// === Admin Authentication ===
const adminSessions = new Map(); // In-memory session store (token -> { loggedInAt })
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

// Constant-time password comparison (no timing side-channel)
const passwordMatches = (provided, expected) => {
    const a = Buffer.from(provided || '');
    const b = Buffer.from(expected || '');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
};

const requireAdminAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Authentication required.' });
    }
    const token = authHeader.split(' ')[1] || '';
    const session = adminSessions.get(token);
    if (!session) {
        return res.status(401).json({ message: 'Invalid or expired session.' });
    }
    if (Date.now() - session.loggedInAt > ADMIN_SESSION_TTL_MS) {
        adminSessions.delete(token);
        return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }
    next();
};

// === Gemini retry helper (transient 429/5xx with exponential backoff) ===
async function generateWithRetry(aiCall, maxAttempts = 3, baseDelayMs = 2000) {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await aiCall();
        } catch (error) {
            lastError = error;
            const isTransient = [429, 500, 502, 503, 504].includes(error?.status)
                || /quota|rate limit|timeout|503|500/i.test(error?.message || '');
            if (!isTransient || attempt === maxAttempts) break;
            const delay = baseDelayMs * Math.pow(2, attempt - 1);
            console.warn(`[AI] Attempt ${attempt} failed (${error.message}). Retrying in ${delay}ms...`);
            await new Promise(r => setTimeout(r, delay));
        }
    }
    throw lastError;
}


// === HTTP retry helper (transient 429/5xx with exponential backoff) ===
async function fetchWithRetry(url, options = {}, maxAttempts = 3, baseDelayMs = 1500) {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const res = await fetch(url, options);
            if (res.status === 429 || res.status >= 500) {
                const wait = baseDelayMs * Math.pow(2, attempt - 1);
                console.warn(`[HTTP] ${res.status} for ${url} — retry ${attempt}/${maxAttempts} in ${wait}ms`);
                res.body?.cancel?.();
                if (attempt === maxAttempts) return res;
                await new Promise(r => setTimeout(r, wait));
                continue;
            }
            return res;
        } catch (error) {
            lastError = error;
            if (attempt === maxAttempts) break;
            await new Promise(r => setTimeout(r, baseDelayMs * attempt));
        }
    }
    throw lastError;
}

// === Background Task Management ===
let backgroundTaskState = {
    status: 'idle',
    message: 'System is idle.',
    progress: { current: 0, total: 0 }
};

// P1-4: Persist task state so progress survives restarts (heartbeat while a task runs)
let taskHeartbeat = null;
let lastTaskSummary = null;

const persistTaskState = async () => {
    try {
        await db.setState('task_state', JSON.stringify(backgroundTaskState));
    } catch (e) {
        console.warn('[SYSTEM] Could not persist task state:', e.message);
    }
};

const setTaskState = (state) => {
    const wasIdle = backgroundTaskState.status === 'idle';
    backgroundTaskState = state;
    persistTaskState();

    if (state.status === 'idle') {
        if (taskHeartbeat) { clearInterval(taskHeartbeat); taskHeartbeat = null; }
    } else if (wasIdle && !taskHeartbeat) {
        // Flush progress to the DB every 5s so a crash loses at most 5s of work
        taskHeartbeat = setInterval(persistTaskState, 5000);
        if (taskHeartbeat.unref) taskHeartbeat.unref();
    }
};

// Manual progress bump that also persists (use inside long loops)
const bumpProgress = (by = 1) => {
    backgroundTaskState.progress.current += by;
};

const restoreTaskState = async () => {
    try {
        const raw = await db.getState('task_state');
        if (raw) {
            const saved = JSON.parse(raw);
            if (saved.status === 'idle') {
                backgroundTaskState = saved;
            } else {
                // Previous process died mid-task: keep the snapshot for the admin panel,
                // but let new tasks start (otherwise the server would stay locked forever).
                lastTaskSummary = {
                    status: saved.status,
                    message: saved.message,
                    progress: saved.progress,
                    interrupted: true,
                };
                backgroundTaskState = {
                    status: 'idle',
                    message: `Recovered after restart. Previous task (${saved.status}) stopped at ${saved.progress?.current ?? 0}/${saved.progress?.total ?? 0}.`,
                    progress: { current: 0, total: 0 },
                    lastTask: lastTaskSummary,
                };
            }
        }
    } catch (e) {
        console.warn('[SYSTEM] Could not restore task state:', e.message);
    }
};

const ai = process.env.API_KEY ? new GoogleGenAI({ apiKey: process.env.API_KEY }) : null;
if (!ai) {
    console.warn("[AI] API_KEY not found in .env. AI metadata enhancement is disabled.");
}

const getStreamUrl = (fileId) => `/api/telegram/stream?file_id=${fileId}`;

// ... All background task functions (enhanceMetadataWithAI, enhanceWithAITags, etc.) remain the same ...
async function enhanceMetadataWithAI() {
    if (!ai) return;

    console.log('[AI] Starting metadata enhancement for unknown songs...');
    
    try {
        const unknownSongs = await db.getUnknownSongs();
        if (unknownSongs.length === 0) {
            console.log('[AI] No unknown songs to enhance.');
            return;
        }
        
        setTaskState({
            status: 'enhancing_metadata',
            message: `Found ${unknownSongs.length} songs to enhance.`,
            progress: { current: 0, total: unknownSongs.length }
        });
        console.log(`[AI] Found ${unknownSongs.length} songs to process in batches.`);

        const BATCH_SIZE = 25;
        for (let i = 0; i < unknownSongs.length; i += BATCH_SIZE) {
            const batch = unknownSongs.slice(i, i + BATCH_SIZE);
            backgroundTaskState.message = `Enhancing metadata: Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`;
            console.log(`[AI] Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`);

            // P1-12: Try MusicBrainz first (free, no quota) before Gemini
            for (const song of batch) {
                if (!song.artist.toLowerCase().includes('unknown') && !song.album.toLowerCase().includes('unknown')) continue;
                try {
                    const mb = await fetchMusicBrainzMetadata(song.title, song.artist);
                    if (mb && (mb.artist || mb.album)) {
                        const finalArtist = song.artist.toLowerCase().includes('unknown') && mb.artist ? mb.artist : song.artist;
                        const finalAlbum = song.album.toLowerCase().includes('unknown') && mb.album ? mb.album : song.album;
                        if (finalArtist !== song.artist || finalAlbum !== song.album) {
                            await db.updateSongMetadata(song.id, finalArtist, finalAlbum);
                            console.log(`[MusicBrainz] Enhanced "${song.title}" → Artist: ${finalArtist}, Album: ${finalAlbum}`);
                            bumpProgress(1);
                        }
                    }
                } catch (e) { /* MusicBrainz non-critical */ }
            }
            // Filter to still-unknown after MusicBrainz pass (skip songs already fixed)
            const stillUnknown = batch.filter(s => s.artist.toLowerCase().includes('unknown') || s.album.toLowerCase().includes('unknown'));
            if (stillUnknown.length === 0) continue;
            if (!ai) continue; // no Gemini configured — MusicBrainz was best effort

            const songsToProcess = stillUnknown.map(song => ({
                id: song.id,
                title: normalizeTitleForSearch(song.title)
            }));

            const systemInstruction = "You are an AI music archivist. Your task is to find metadata for a list of songs using Google Search. You MUST respond with ONLY a valid JSON array. Each object in the array must correspond to a song from the input and have three keys: `id` (the original ID provided), `artist`, and `album`. Do not include any other text, explanations, or markdown formatting like ```json. If you cannot find information for a song, the value for `artist` and `album` should be a string containing the word 'Unknown'.";
            const prompt = `Find metadata for the following songs:\n${JSON.stringify(songsToProcess)}`;

            try {
                const response = await generateWithRetry(() => ai.models.generateContent({
                    model: "gemini-2.5-flash",
                    contents: prompt,
                    config: {
                        tools: [{ googleSearch: {} }],
                        systemInstruction: systemInstruction,
                    },
                }));

                let text = response.text.trim();
                if (text.startsWith('```json')) {
                    text = text.substring(7, text.length - 3).trim();
                } else if (text.startsWith('```')) {
                    text = text.substring(3, text.length - 3).trim();
                }
                
                let metadataArray;
                try {
                    metadataArray = JSON.parse(text);
                } catch (e) {
                    console.warn(`[AI] Failed to parse JSON for batch. Response was not valid JSON: ${text}`);
                    continue;
                }
                
                if(!Array.isArray(metadataArray)) {
                    console.warn(`[AI] Parsed response is not an array. Skipping batch. Response: ${text}`);
                    continue;
                }

                for (const metadata of metadataArray) {
                    const { id, artist: newArtist, album: newAlbum } = metadata;
                    const originalSong = stillUnknown.find(s => s.id === id) || batch.find(s => s.id === id);

                    if (!originalSong) {
                        console.warn(`[AI] Received metadata for an unknown song ID in batch: ${id}. Skipping.`);
                        continue;
                    }
                    
                    const finalArtist = (originalSong.artist.includes('Unknown') && newArtist && !newArtist.includes('Unknown'))
                        ? newArtist
                        : originalSong.artist;

                    const finalAlbum = (originalSong.album.includes('Unknown') && newAlbum && !newAlbum.includes('Unknown'))
                        ? newAlbum
                        : originalSong.album;
                    
                    if (finalArtist !== originalSong.artist || finalAlbum !== originalSong.album) {
                        await db.updateSongMetadata(id, finalArtist, finalAlbum);
                        console.log(`[AI] Enhanced "${originalSong.title}". Artist: ${finalArtist}, Album: ${finalAlbum}`);
                    }
                     bumpProgress(1);
                }
            } catch (error) {
                console.error(`[AI] Error processing batch:`, error);
            }
             await new Promise(resolve => setTimeout(resolve, 2000));
        }

    } catch (error) {
        console.error('[AI] A critical error occurred during metadata enhancement:', error);
    }
    console.log('[AI] Metadata enhancement process finished.');
}
const ScoredValueSchema = {
    type: Type.OBJECT,
    properties: {
        value: { type: Type.STRING },
        score: { type: Type.NUMBER },
    },
    required: ['value', 'score'],
};

const tagsSchema = {
    type: Type.OBJECT,
    properties: {
        genre: ScoredValueSchema,
        subGenre: ScoredValueSchema,
        moods: { type: Type.ARRAY, items: ScoredValueSchema },
        instruments: { type: Type.ARRAY, items: ScoredValueSchema },
        vocalStyle: ScoredValueSchema,
        era: ScoredValueSchema,
    },
    required: ['genre', 'moods', 'instruments'],
};

/**
 * Tag one song: Gemini research (Google Search) → structured JSON → DB.
 * Throws on failure so the caller can dead-letter the song (P2-9).
 */
async function tagSingleSong(song) {
    if (!ai) throw new Error('AI service is not configured.');

    const researchSystemInstruction = "You are a music intelligence expert. For the given song, use Google Search to find detailed information including its lyrics, primary genre, sub-genre, mood, cultural context, specific instruments used (e.g., 'synthesizer', 'acoustic guitar'), vocal style (e.g., 'falsetto', 'operatic'), and the era it belongs to (e.g., '1980s'). Consolidate all this information into a single, comprehensive text summary. Do not use JSON or markdown.";
    const researchPrompt = `Find information for the song "${song.title}" by "${song.artist}".`;

    const researchResponse = await generateWithRetry(() => ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: researchPrompt,
        config: {
            systemInstruction: researchSystemInstruction,
            tools: [{ googleSearch: {} }],
        },
    }));
    const researchText = researchResponse.text;

    const formatSystemInstruction = "You are a data formatting AI. Take the provided text summary about a song and format it into a JSON object that strictly adheres to the provided schema. Provide a confidence score from 0.0 to 1.0 for each value based on the provided text. If some information is missing, use a sensible default (e.g., 'instrumental' for vocalStyle if no vocals are mentioned) and assign a low score.";
    const formatResponse = await generateWithRetry(() => ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Format the following text into the required JSON structure:\n\n${researchText}`,
        config: {
            systemInstruction: formatSystemInstruction,
            responseMimeType: 'application/json',
            responseSchema: tagsSchema,
        },
    }));

    let formattedJson;
    try {
        formattedJson = JSON.parse(formatResponse.text);
    } catch {
        throw new Error('Formatting step did not return valid JSON.');
    }

    await db.updateSongTags(song.id, JSON.stringify(formattedJson));
    console.log(`[AI Tagging] Successfully tagged song ID ${song.id}: "${song.title}".`);
}

async function enhanceWithAITags() {
    if (!ai) return;
    // P2-9: dead-letter failed songs so transient API errors are retried on the next run
    const failed = [];

    const isFullRetag = backgroundTaskState.status === 'retagging_all';
    if (!isFullRetag) {
        console.log('[AI Tagging] Starting AI structured tagging process for untagged songs...');
    }

    try {
        const songsToProcess = isFullRetag
            ? await db.getAllSongs()
            : await db.getUntaggedSongs();

        if (songsToProcess.length === 0) {
            console.log('[AI Tagging] No songs to tag.');
            return;
        }

        if (!isFullRetag) {
            setTaskState({
                status: 'tagging',
                message: `Found ${songsToProcess.length} untagged songs.`,
                progress: { current: 0, total: songsToProcess.length }
            });
        } else {
            backgroundTaskState.progress.total = songsToProcess.length;
        }

        console.log(`[AI Tagging] Found ${songsToProcess.length} songs to tag in batches.`);

        const BATCH_SIZE = 5;
        for (let i = 0; i < songsToProcess.length; i += BATCH_SIZE) {
            const batch = songsToProcess.slice(i, i + BATCH_SIZE);
            backgroundTaskState.message = `Tagging batch ${Math.floor(i / BATCH_SIZE) + 1} of ${Math.ceil(songsToProcess.length / BATCH_SIZE)}`;
            console.log(`[AI Tagging] Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`);

            for (const song of batch) {
                try {
                    await tagSingleSong(song);
                    bumpProgress(1);
                } catch (error) {
                    console.error(`[AI Tagging] Error processing song ID ${song.id} ("${song.title}"):`, error.message);
                    failed.push({ id: song.id, title: song.title, error: error.message, at: new Date().toISOString() });
                    bumpProgress(1); // Increment to avoid getting stuck
                }
            }

            // Pause between batches to avoid overwhelming the API
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    } catch (error) {
        console.error('[AI Tagging] A critical error occurred during the tagging process:', error);
    }
    if (failed.length) {
        await db.setState('tagging_dead_letter', JSON.stringify(failed)).catch(() => {});
        console.warn(`[AI Tagging] ${failed.length} song(s) left untagged — queued in the dead-letter list for retry.`);
    } else {
        await db.setState('tagging_dead_letter', '[]').catch(() => {});
    }
    console.log('[AI Tagging] Tagging process finished.');
}

// Retry the dead-letter list (called from the admin panel / cron)
async function retryDeadLetterSongs() {
    if (!ai) return { retried: 0, remaining: 0 };
    const raw = await db.getState('tagging_dead_letter').catch(() => null);
    let entries = [];
    try { entries = JSON.parse(raw || '[]'); } catch { entries = []; }
    if (!Array.isArray(entries) || entries.length === 0) return { retried: 0, remaining: 0 };

    console.log(`[AI Tagging] Retrying ${entries.length} dead-letter song(s)...`);
    const enabled = { status: 'tagging', message: 'Retrying failed songs...', progress: { current: 0, total: entries.length } };
    setTaskState(enabled);

    const stillFailing = [];
    for (const entry of entries) {
        const song = await db.getSongById(entry.id).catch(() => null);
        if (!song) continue;
        try {
            await tagSingleSong(song);
            bumpProgress(1);
        } catch (error) {
            stillFailing.push({ ...entry, error: error.message, at: new Date().toISOString() });
            bumpProgress(1);
        }
        await new Promise(r => setTimeout(r, 1500));
    }
    await db.setState('tagging_dead_letter', JSON.stringify(stillFailing)).catch(() => {});
    setTaskState({ status: 'idle', message: 'System is idle.', progress: { current: 0, total: 0 } });
    return { retried: entries.length, remaining: stillFailing.length };
}


async function runFullRetaggingTask() {
    if (backgroundTaskState.status !== 'idle') {
        console.log('[SYSTEM] Background task is already running. Skipping full re-tag.');
        return;
    }
    console.log('[SYSTEM] Starting full library re-tagging task...');
    setTaskState({ status: 'retagging_all', message: 'Resetting all existing AI tags...', progress: { current: 0, total: 0 } });

    try {
        await db.resetAllAiTags();
        console.log('[SYSTEM] All AI tags and overrides have been wiped. Starting full tagging process.');
        backgroundTaskState.message = 'All tags reset. Starting re-analysis...';
        await enhanceWithAITags();
    } catch (error) {
        console.error('[SYSTEM] Error in full re-tagging task execution:', error);
    } finally {
        setTaskState({ status: 'idle', message: 'System is idle.', progress: { current: 0, total: 0 } });
        console.log('[SYSTEM] Full re-tagging task is complete.');
    }
}


async function runSystemSyncAndTaggingTasks() {
    if (backgroundTaskState.status !== 'idle') {
        console.log('[SYSTEM] Background task is already running. Skipping.');
        return;
    }
    
    try {
        await syncWithTelegram();
        console.log('[SYSTEM] Starting AI metadata and tagging enhancement...');
        await enhanceMetadataWithAI();
        await enhanceWithAITags();
    } catch (error) {
        console.error('[SYSTEM] Error in background task execution:', error);
    } finally {
        setTaskState({ status: 'idle', message: 'System is idle.', progress: { current: 0, total: 0 } });
        console.log('[SYSTEM] All background tasks are complete.');
    }
}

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

        const res = await fetchWithRetry(url, { headers: { 'User-Agent': userAgent } });
        if (res.ok) {
            const data = await res.json();
            if (data.syncedLyrics || data.plainLyrics) {
                return data.syncedLyrics || data.plainLyrics;
            }
        }
    } catch (e) {
        console.warn(`[LRCLIB] Exact match check failed for "${cleanTitle}":`, e.message);
    }

    // Try 2: General search fallback (/api/search)
    try {
        const searchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`;
        const res = await fetchWithRetry(searchUrl, { headers: { 'User-Agent': userAgent } });
        if (res.ok) {
            const results = await res.json();
            if (results && results.length > 0) {
                // Filter by matching the artist name (case-insensitive)
                const artistFiltered = results.filter(r => 
                    r.artistName.toLowerCase().includes(cleanArtist.toLowerCase()) ||
                    cleanArtist.toLowerCase().includes(r.artistName.toLowerCase())
                );
                
                const candidateList = artistFiltered.length > 0 ? artistFiltered : results;

                // Score candidates:
                // - Prioritize synced lyrics (+1000 pts)
                // - Proximity of duration matching (+500 pts for within 3s, +200 pts for within 10s)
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
        console.warn(`[LRCLIB] Search fallback failed for "${cleanTitle}":`, e.message);
    }

    return null;
}

async function syncWithTelegram() {
    console.log('[SYNC] Starting synchronization with Telegram...');
    setTaskState({ status: 'syncing', message: 'Connecting to Telegram...', progress: { current: 0, total: 1 } });
    
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const channelId = process.env.TELEGRAM_CHANNEL_ID;

    if (!botToken || !channelId) {
        console.error('[SYNC] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID in .env file.');
        return;
    }

    // Resume from the last processed update (persisted in DB) instead of replaying history
    let offset = parseInt(await db.getState('tg_offset'), 10) || 0;

    try {
        let totalUpdates = 0;
        while (true) {
            backgroundTaskState.message = `Fetching updates... (found ${totalUpdates} new)`;
            const tgApiUrl = `https://api.telegram.org/bot${botToken}/getUpdates?offset=${offset}&limit=100&allowed_updates=["channel_post"]`;
            const response = await fetchWithRetry(tgApiUrl, {}, 3);

            if (!response.ok) {
                const errorData = await response.json();
                console.error('[SYNC] Telegram API error (getUpdates):', errorData);
                break;
            }

            const data = await response.json();
            const updates = data.result;

            if (!updates || updates.length === 0) {
                console.log('[SYNC] No more new updates found.');
                break;
            }

            totalUpdates += updates.length;
            for (const update of updates) {
                const post = update.channel_post;
                if (!post || !post.audio) continue; 
                if (!(post.chat.id.toString() === channelId.toString() || post.chat.username === channelId.replace('@', ''))) continue; 

                const audio = post.audio;
                if (await db.songExists(audio.file_id)) continue;

                // Smart metadata-based deduplication (Scenario B)
                const incomingTitle = audio.title || audio.file_name?.replace(/\.[^/.]+$/, "") || 'Unknown Title';
                const incomingArtist = audio.performer || 'Unknown Artist';
                const incomingDuration = audio.duration;

                const duplicateId = await db.findDuplicateSong(incomingTitle, incomingArtist, incomingDuration);
                if (duplicateId) {
                    console.log(`[SYNC] Skipping duplicate Telegram post: "${incomingTitle}" by "${incomingArtist}" already exists in the library.`);
                    continue;
                }

                console.log(`[SYNC] New song found: ${audio.file_name || audio.title}. Fetching metadata...`);

                try {
                    const getFileUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${audio.file_id}`;
                    const fileInfoResponse = await fetch(getFileUrl);
                    const fileInfo = await fileInfoResponse.json();

                    if (!fileInfo.ok) {
                        console.warn(`[SYNC] Could not get file info for ${audio.file_name}. Skipping. Reason: ${fileInfo.description}`);
                        continue;
                    }

                    const filePath = fileInfo.result.file_path;
                    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;
                    
                    const fileChunkResponse = await fetch(fileUrl, { headers: { 'Range': 'bytes=0-3145728' } });
                    const buffer = await fileChunkResponse.buffer();
                    const tags = NodeID3.read(buffer);

                    let resizedPicture = null;
                    if (tags && tags.image && tags.image.imageBuffer) {
                        try {
                            const jpegBuf = await sharp(tags.image.imageBuffer).resize(200, 200, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer();
                            resizedPicture = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
                            // S-6: if Supabase Storage is configured, upload and store URL instead of base64
                            resizedPicture = await uploadCover(audio.file_id, resizedPicture);
                        } catch(sharpError) {
                            console.warn(`[SYNC] Could not resize thumbnail for ${tags.title || audio.file_name}. Error:`, sharpError.message);
                        }
                    }

                    // Extract and resolve dynamic tags
                    const parsedTitle = tags?.title || audio.title || audio.file_name?.replace(/\.[^/.]+$/, "") || 'Unknown Title';
                    const parsedArtist = tags?.artist || audio.performer || 'Unknown Artist';
                    const parsedAlbum = tags?.album || 'Unknown Album';
                    const parsedDuration = audio.duration;

                    // Query LRCLIB for synced scrolling lyrics (skipped if we already checked recently)
                    console.log(`[SYNC] Querying LRCLIB for synced lyrics: "${parsedTitle}" by "${parsedArtist}"`);
                    let resolvedLyrics = await fetchLyricsFromLrclib(parsedTitle, parsedArtist, parsedAlbum, parsedDuration);

                    // Fallback to local embedded ID3 lyrics if LRCLIB was empty
                    if (!resolvedLyrics) {
                        resolvedLyrics = tags?.unsynchronisedLyrics?.text || tags?.unsynchronisedLyrics || tags?.lyrics?.lyrics || tags?.lyrics?.text || tags?.comment?.text || null;
                        if (resolvedLyrics) {
                            console.log(`[SYNC] Synced lyrics not found on LRCLIB. Falling back to embedded ID3 lyrics.`);
                        } else {
                            console.log(`[SYNC] No lyrics found on LRCLIB or inside ID3 tags.`);
                        }
                    } else {
                        console.log(`[SYNC] Synced lyrics found and cached from LRCLIB!`);
                    }
                    // Negative-cache the lookup so we don't re-query LRCLIB every sync cycle
                    await db.markLyricsChecked(audio.file_id).catch(() => {});

                    const trackData = {
                        id: audio.file_id, file_id: audio.file_id, file_name: audio.file_name || 'Unknown File',
                        title: parsedTitle,
                        artist: parsedArtist, album: parsedAlbum,
                        lyrics: resolvedLyrics, picture: resizedPicture,
                        src: getStreamUrl(audio.file_id), duration: audio.duration,
                    };
                    await db.addSong(trackData);
                    console.log(`[SYNC] Successfully added "${trackData.title}" to database.`);

                } catch (metaError) {
                    console.error(`[SYNC] Failed to process metadata for file_id ${audio.file_id}:`, metaError);
                }
            }
            offset = updates[updates.length - 1].update_id + 1;
        }
        await db.setState('tg_offset', String(offset));
        console.log(`[SYNC] Sync offset persisted: ${offset}`);
    } catch (error) {
        console.error('[SYNC] A critical error occurred during sync:', error);
    }
    console.log('[SYNC] Synchronization process finished.');
}


// === API Routes ===

// --- Admin Routes (Secure) ---
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

app.post('/api/admin/login', authLimiter, (req, res) => {
    const { password } = req.body;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminPassword) {
        return res.status(500).json({ message: 'Admin password is not set on the server.' });
    }
    if (typeof password !== 'string' && password != null) {
        return res.status(400).json({ message: 'Invalid request.' });
    }
    if (passwordMatches(password, adminPassword)) {
        const token = crypto.randomBytes(32).toString('hex');
        adminSessions.set(token, { loggedInAt: Date.now() });
        return res.status(200).json({ token });
    }
    return res.status(401).json({ message: 'Invalid password.' });
});

app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
    const token = (req.headers.authorization || '').split(' ')[1] || '';
    adminSessions.delete(token);
    res.status(200).json({ message: 'Logged out.' });
});

// Health probe for hosting platform / uptime monitoring
app.get('/healthz', async (req, res) => {
    let dbOk = true;
    try {
        await db.getState('healthcheck');
    } catch {
        dbOk = false;
    }
    if (!dbOk) return res.status(503).json({ status: 'unhealthy', db: false });
    res.json({ status: 'ok', db: true, task: backgroundTaskState.status });
});

app.get('/api/admin/system/status', requireAdminAuth, (req, res) => {
    res.json(backgroundTaskState);
});

app.post('/api/admin/system/trigger-tasks', requireAdminAuth, (req, res) => {
    if (backgroundTaskState.status !== 'idle') {
        return res.status(429).json({ message: 'A task is already in progress.' });
    }
    console.log('[API] Manual background task trigger received from admin panel.');
    runSystemSyncAndTaggingTasks();
    res.status(202).json({ message: 'Background tasks initiated.' });
});

app.post('/api/admin/system/trigger-retag', requireAdminAuth, (req, res) => {
    if (backgroundTaskState.status !== 'idle') {
        return res.status(429).json({ message: 'A task is already in progress.' });
    }
    console.log('[API] Manual full re-tagging task trigger received from admin panel.');
    runFullRetaggingTask();
    res.status(202).json({ message: 'Full re-tagging task initiated.' });
});

app.post('/api/admin/song/delete', requireAdminAuth, async (req, res) => {
    const { songId } = req.body;
    if (!songId) {
        return res.status(400).json({ message: 'songId is required.' });
    }
    try {
        console.log(`[API] Admin requested deletion of song ID: ${songId}`);
        await db.deleteSong(songId);
        res.status(200).json({ message: 'Song successfully deleted.' });
    } catch (error) {
        console.error('[API] Error deleting song:', error);
        res.status(500).json({ error: 'Could not delete song.' });
    }
});

app.get('/api/admin/dead-letter', requireAdminAuth, async (req, res) => {
    const raw = await db.getState('tagging_dead_letter').catch(() => null);
    let entries = [];
    try { entries = JSON.parse(raw || '[]'); } catch { entries = []; }
    res.json({ count: Array.isArray(entries) ? entries.length : 0, entries: Array.isArray(entries) ? entries : [] });
});

app.post('/api/admin/dead-letter/retry', requireAdminAuth, async (req, res) => {
    if (backgroundTaskState.status !== 'idle') {
        return res.status(429).json({ message: 'A task is already in progress.' });
    }
    const result = await retryDeadLetterSongs();
    res.json(result);
});

// --- P1-11: Curation queue (missing lyrics / cover art) ---
app.get('/api/admin/curation/queue', requireAdminAuth, async (req, res) => {
    try {
        const [noLyrics, noCover] = await Promise.all([
            db.getSongsWithoutLyrics(),
            db.getSongsMissingCover(),
        ]);
        const slim = (rows) => rows.map(s => ({
            id: s.id, title: s.title, artist: s.artist, album: s.album,
            duration: s.duration, has_lyrics: !!(s.lyrics && s.lyrics.trim()),
            has_cover: !!(s.picture && s.picture.trim()),
            lyrics_checked_at: s.lyrics_checked_at || null,
        }));
        res.json({ missingLyrics: slim(noLyrics), missingCover: slim(noCover) });
    } catch (error) {
        console.error('[API] Curation queue failed:', error);
        res.status(500).json({ error: 'Could not load curation queue.' });
    }
});

// Retry LRCLIB with a relaxed match for one song or the whole queue
app.post('/api/admin/curation/retry-lyrics', requireAdminAuth, async (req, res) => {
    const { songId, limit } = req.body || {};
    try {
        let targets;
        if (songId) {
            const song = await db.getSongById(songId);
            if (!song) return res.status(404).json({ error: 'Song not found.' });
            targets = [song];
        } else {
            targets = (await db.getSongsWithoutLyrics()).slice(0, Math.min(parseInt(limit, 10) || 25, 200));
        }

        const results = { checked: 0, found: 0 };
        for (const song of targets) {
            results.checked++;
            const lyrics = await fetchLyricsFromLrclib(song.title, song.artist, song.album, song.duration);
            if (lyrics) {
                await db.updateLyrics(song.id, lyrics);
                results.found++;
            } else {
                await db.markLyricsChecked(song.id);
            }
            await new Promise(r => setTimeout(r, 500)); // be kind to LRCLIB
        }
        res.json(results);
    } catch (error) {
        console.error('[API] Lyrics retry failed:', error);
        res.status(500).json({ error: 'Lyrics retry failed.' });
    }
});

// Manual lyric edit from the admin curation panel
app.post('/api/admin/curation/set-lyrics', requireAdminAuth, async (req, res) => {
    const { songId, lyrics } = req.body || {};
    if (typeof songId !== 'string' || !songId || typeof lyrics !== 'string' || lyrics.length > 100_000) {
        return res.status(400).json({ error: 'songId and lyrics (string) are required.' });
    }
    await db.updateLyrics(songId, lyrics);
    res.json({ message: 'Lyrics saved.' });
});

// Manual cover upload (data URI or public URL)
app.post('/api/admin/curation/set-cover', requireAdminAuth, async (req, res) => {
    const { songId, picture } = req.body || {};
    if (typeof songId !== 'string' || !songId || typeof picture !== 'string' || picture.length > 2_000_000) {
        return res.status(400).json({ error: 'songId and picture (data URI or URL) are required.' });
    }
    const stored = await uploadCover(songId, picture);
    await db.updateSongCover(songId, stored);
    res.json({ message: 'Cover saved.', stored });
});

// --- P1-6: External cron entry point (Render Cron Job / Supabase pg_cron / GitHub Action) ---
// Protected by CRON_SECRET. Lets you drop the in-process 5-min interval entirely.
app.post('/api/cron/sync', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
        // No secret configured → endpoint stays closed rather than becoming a free Gemini trigger
        console.warn('[CRON] CRON_SECRET is not set — /api/cron/sync is disabled.');
        return res.status(503).json({ error: 'CRON_SECRET is not configured on the server.' });
    }
    const provided = req.headers['x-cron-secret'] || req.query.secret;
    if (typeof provided !== 'string' || !passwordMatches(provided, secret)) {
        return res.status(401).json({ error: 'Unauthorized.' });
    }
    if (backgroundTaskState.status !== 'idle') {
        return res.status(202).json({ message: 'Task already running.', status: backgroundTaskState.status });
    }
    runSystemSyncAndTaggingTasks();
    res.status(202).json({ message: 'Sync started.' });
});


// --- Public API Routes ---
app.get('/api/telegram/files', async (req, res) => {
    try {
        // ?lite=1 omits heavy base64 picture + lyrics columns (list views)
        const lite = req.query.lite === '1' || req.query.lite === 'true';
        let songs = lite
            ? await db.getAllSongsLite()
            : await db.getAllSongs();

        // Optional pagination: ?limit=50&offset=0
        const limit = parseInt(req.query.limit, 10);
        const offset = parseInt(req.query.offset, 10);
        if (Number.isFinite(limit) && limit > 0 && limit <= 500) {
            const off = Number.isFinite(offset) && offset > 0 ? offset : 0;
            songs = songs.slice(off, off + limit);
        }

        if (lite) {
            res.set('Cache-Control', 'public, max-age=300');
        }
        res.json(songs);
    } catch (error) {
        console.error('[API] Error listing songs:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Cover art endpoint — serves the stored image directly so list payloads stay small
// and the browser can cache covers indefinitely (they never change for a file_id).
app.get('/api/telegram/cover/:id', async (req, res) => {
    try {
        const picture = await db.getSongCover(req.params.id);
        if (!picture) return res.status(404).end();

        // Already hosted elsewhere (Supabase Storage / CDN) → let the browser fetch it directly
        if (/^https?:\/\//i.test(picture)) {
            res.set('Cache-Control', 'public, max-age=31536000, immutable');
            return res.redirect(302, picture);
        }

        const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(picture);
        if (!match) return res.status(404).end();

        const buffer = Buffer.from(match[2], 'base64');
        res.set('Content-Type', match[1]);
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
        res.set('ETag', `"${req.params.id}-cover"`);
        res.send(buffer);
    } catch (error) {
        console.error('[API] Error serving cover:', error.message);
        res.status(500).end();
    }
});

// Detail endpoint for a single song (includes picture + lyrics)
app.get('/api/telegram/songs/:id', async (req, res) => {
    try {
        const song = await db.getSongById(req.params.id);
        if (!song) return res.status(404).json({ error: 'Song not found.' });
        res.set('Cache-Control', 'public, max-age=300');
        res.json(song);
    } catch (error) {
        console.error('[API] Error fetching song:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.post('/api/ai/feedback/remove-tag', aiLimiter, async (req, res) => {
    const { songId, tag } = req.body || {};
    if (typeof songId !== 'string' || songId.length < 1 || songId.length > 128
        || typeof tag !== 'string' || tag.length < 1 || tag.length > 128) {
        return res.status(400).json({ error: 'songId and tag are required (strings, max 128 chars).' });
    }
    try {
        const exists = await db.songExists(songId);
        if (!exists) {
            return res.status(404).json({ error: 'Song not found.' });
        }
        await db.addTagOverride(songId, tag.trim().toLowerCase());
        res.status(200).json({ message: 'Feedback received.' });
    } catch (error) {
        console.error('[API] Error saving tag override:', error);
        res.status(500).json({ error: 'Could not save feedback.' });
    }
});

// P1-7: Issue short-lived signed stream URLs instead of exposing bare file_ids
app.post('/api/telegram/stream-token', streamLimiter, (req, res) => {
    const { fileId } = req.body || {};
    const ttl = Math.min(Math.max(parseInt(req.body?.ttl, 10) || 3600, 60), 6 * 3600);
    if (typeof fileId !== 'string' || fileId.length < 1 || fileId.length > 256) {
        return res.status(400).json({ error: 'fileId is required.' });
    }
    const token = signStreamToken(fileId, ttl);
    res.json({ token, expiresIn: ttl, url: `/api/telegram/stream?file_id=${encodeURIComponent(fileId)}&token=${token}` });
});

app.get('/api/telegram/stream', streamLimiter, streamAuthMiddleware, async (req, res) => {
    // A valid signed token is authoritative for the file_id
    const file_id = req.verifiedFileId || req.query.file_id;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (typeof file_id !== 'string' || file_id.length < 1 || file_id.length > 256) {
        return res.status(400).send('Invalid file_id.');
    }
    if (!botToken) {
        return res.status(503).send('Server misconfiguration.');
    }

    const controller = new AbortController();
    const upstreamTimeout = setTimeout(() => controller.abort(), 30000);

    try {
        const getFileUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(file_id)}`;
        const fileInfoResponse = await fetch(getFileUrl, { signal: controller.signal });
        if (!fileInfoResponse.ok) throw new Error('Failed to get file info.');

        const fileInfo = await fileInfoResponse.json();
        const filePath = fileInfo.result.file_path;

        // Securely redirect to Cloudflare Worker proxy if configured
        const cfWorkerUrl = process.env.CLOUDFLARE_WORKER_URL;
        if (cfWorkerUrl) {
            // Trim trailing slash if present
            const baseUrl = cfWorkerUrl.endsWith('/') ? cfWorkerUrl.slice(0, -1) : cfWorkerUrl;
            console.log(`[STREAM] Redirecting stream for file_id ${file_id} via Cloudflare Worker: ${filePath}`);
            return res.redirect(302, `${baseUrl}/?path=${encodeURIComponent(filePath)}`);
        }

        console.warn(`[STREAM] CLOUDFLARE_WORKER_URL not configured. Streaming directly via Render backend (Consumes server bandwidth).`);
        const fileUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;

        const range = req.headers.range;
        const fetchOptions = range ? { headers: { 'Range': range }, signal: controller.signal } : { signal: controller.signal };

        const fileResponse = await fetch(fileUrl, fetchOptions);
        if (!fileResponse.ok) return res.status(fileResponse.status).send('Failed to download file from Telegram.');

        const contentLength = fileResponse.headers.get('content-length');
        const contentRange = fileResponse.headers.get('content-range');

        res.status(range && contentRange ? 206 : 200);
        if (range && contentRange) res.setHeader('Content-Range', contentRange);

        res.setHeader('Content-Type', fileResponse.headers.get('content-type') || 'audio/mpeg');
        res.setHeader('Content-Length', contentLength);
        res.setHeader('Accept-Ranges', 'bytes');

        for await (const chunk of fileResponse.body) {
            if (!res.write(chunk)) await new Promise(resolve => res.once('drain', resolve));
        }
        res.end();
    } catch (error) {
        console.error(`[STREAM] Server error for file_id ${file_id}:`, error.message);
        if (!res.headersSent) res.status(500).send('Internal Server Error');
    } finally {
        clearTimeout(upstreamTimeout);
    }
});

// P1-13: Free local search — Postgres FTS + pg_trgm, no Gemini call, no quota.
// Used as the primary path when ?local=1 / no API key, and as fallback when Gemini fails.
app.post('/api/search', streamLimiter, async (req, res) => {
    const { prompt } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length < 2 || prompt.length > 500) {
        return res.status(400).json({ error: 'Search prompt is required (2-500 chars).' });
    }
    try {
        const rows = await db.localSearch(prompt, 60);
        res.set('Cache-Control', 'public, max-age=60');
        res.json(rows);
    } catch (error) {
        console.error('[API] Local search failed:', error);
        res.status(500).json({ error: 'Search failed.' });
    }
});

app.post('/api/ai/search', aiLimiter, async (req, res) => {
    const { prompt } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length < 2 || prompt.length > 500) {
        return res.status(400).json({ error: 'Search prompt is required (2-500 chars).' });
    }

    // No AI key or explicit local mode → free FTS/trigram search
    if (!ai || req.query.local === '1') {
        try {
            const rows = await db.localSearch(prompt, 60);
            return res.json(rows);
        } catch (error) {
            console.error('[API] Local search failed:', error);
            return res.status(500).json({ error: 'Search failed.' });
        }
    }

    try {
        const systemInstruction = "You are an AI search query interpreter for a music library. The user will provide a natural language query. Your task is to extract a list of relevant keywords or tags that can be used to search the library's metadata. The tags should cover genre, mood, instruments, era, etc. Respond with ONLY a valid JSON array of strings. Do not include any other text or markdown.";
        const tagResponse = await generateWithRetry(() => ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: prompt,
            config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
        }));
        
        const searchTags = new Set(JSON.parse(tagResponse.text).map(tag => tag.toLowerCase()));
        if(searchTags.size === 0) return res.json([]);

        const allSongs = await db.getAllSongs();
        const rankedSongs = scoreBySearchTags(allSongs.filter(s => s.ai_tags), searchTags);
        res.json(rankedSongs.map(slimTrack));

    } catch (error) {
        // Gemini quota/outage → degrade to the free local search instead of failing the user
        console.warn('[API] AI search failed, falling back to local search:', error.message);
        try {
            const rows = await db.localSearch(prompt, 60);
            return res.json(rows);
        } catch {
            res.status(500).json({ error: "Failed to perform AI search." });
        }
    }
});


// Recommendation payloads only need list-view fields — never ship base64 covers or lyrics
const slimTrack = (track) => ({
    ...track,
    picture: track.picture ? `/api/telegram/cover/${track.id}` : null,
    lyrics: null,
});
// --- AI helpers proxied from the browser (keeps the Gemini key server-side only) ---
app.post('/api/ai/generate-image', aiLimiter, async (req, res) => {
    if (!ai) return res.status(503).json({ error: 'AI service is not configured.' });
    const { prompt } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length < 3 || prompt.length > 1000) {
        return res.status(400).json({ error: 'Prompt is required (3-1000 chars).' });
    }
    try {
        const response = await generateWithRetry(() => ai.models.generateImages({
            model: 'imagen-3.0-generate-002',
            prompt,
            config: { numberOfImages: 1, outputMimeType: 'image/jpeg', aspectRatio: '1:1' },
        }));
        const bytes = response.generatedImages?.[0]?.image?.imageBytes;
        if (!bytes) return res.status(502).json({ error: 'No image was generated.' });
        res.json({ image: bytes });
    } catch (error) {
        console.error('[AI] Image generation failed:', error.message);
        res.status(500).json({ error: 'Failed to generate image.' });
    }
});

app.post('/api/ai/analyze-lyrics', aiLimiter, async (req, res) => {
    if (!ai) return res.status(503).json({ error: 'AI service is not configured.' });
    const { lyrics } = req.body || {};
    if (typeof lyrics !== 'string' || lyrics.trim().length < 10 || lyrics.length > 20000) {
        return res.status(400).json({ error: 'Lyrics are required (10-20000 chars).' });
    }
    try {
        const response = await generateWithRetry(() => ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Here are the lyrics:\n\n${lyrics}`,
            config: {
                systemInstruction: 'You are a music expert. Analyze the provided song lyrics and provide a brief, insightful summary (2-3 sentences) about their meaning, mood, and potential story. Be concise and engaging.',
            },
        }));
        res.json({ analysis: response.text });
    } catch (error) {
        console.error('[AI] Lyrics analysis failed:', error.message);
        res.status(500).json({ error: 'Failed to analyze lyrics.' });
    }
});

app.post('/api/ai/recommendations', aiLimiter, async (req, res) => {
    const { listeningHistory, relatedToTrackId } = req.body || {};
    const RECOMMENDATION_COUNT = 16;

    try {
        const allTracks = await db.getAllSongs();

        if (relatedToTrackId) {
            if (typeof relatedToTrackId !== 'string') {
                return res.status(400).json({ error: 'relatedToTrackId must be a string.' });
            }
            return res.json(scoreRelatedTracks(allTracks, relatedToTrackId, RECOMMENDATION_COUNT).map(slimTrack));
        }

        if (Array.isArray(listeningHistory) && listeningHistory.length > 0) {
            const overrides = await db.getAllOverrides();
            return res.json(scoreByTasteProfile(allTracks, listeningHistory, overrides, RECOMMENDATION_COUNT).map(slimTrack));
        }

        return res.status(400).json({ error: 'Request must include listeningHistory or relatedToTrackId.' });
    } catch (error) {
        console.error('Error getting recommendations:', error);
        res.status(500).json({ error: "Failed to get AI recommendations." });
    }
});


// === Server Initialization ===
const SYNC_INTERVAL_MS = Math.max(60_000, parseInt(process.env.SYNC_INTERVAL_MIN || '5', 10) * 60 * 1000);
// P1-6: set DISABLE_INTERNAL_SCHEDULER=1 when an external cron drives POST /api/cron/sync
const INTERNAL_SCHEDULER_DISABLED = process.env.DISABLE_INTERNAL_SCHEDULER === '1'
    || process.env.SYNC_INTERVAL_MIN === '0';

const server = app.listen(PORT, async () => {
    console.log(`AuraBeat Backend is running on http://localhost:${PORT}`);
    console.log(`Admin panel available at http://localhost:${PORT}/admin`);
    await db.initDb();
    await restoreTaskState();

    if (process.env.SKIP_BOOT_SYNC === '1' || INTERNAL_SCHEDULER_DISABLED) {
        console.log('[INIT] Boot sync skipped (SKIP_BOOT_SYNC / external scheduler).');
    } else {
        console.log('[INIT] Performing initial sync...');
        runSystemSyncAndTaggingTasks();
    }

    let syncTimer = null;
    if (INTERNAL_SCHEDULER_DISABLED) {
        console.log('[INIT] Internal scheduler disabled — expecting POST /api/cron/sync from an external cron.');
    } else {
        syncTimer = setInterval(() => {
            console.log(`[AUTO-SYNC] Triggering scheduled background sync.`);
            runSystemSyncAndTaggingTasks();
        }, SYNC_INTERVAL_MS);
        console.log(`[INIT] Backend is ready. Automatic sync scheduled every ${SYNC_INTERVAL_MS / 60000} minutes.`);
    }

    // Graceful shutdown — release DB connections before exit
    const shutdown = async (signal) => {
        console.log(`[SYSTEM] ${signal} received — shutting down gracefully...`);
        if (syncTimer) clearInterval(syncTimer);
        server.close();
        await db.closeDb();
        process.exit(0);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
});
