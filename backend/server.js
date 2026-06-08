

import express from 'express';
import fetch from 'node-fetch';
import cors from 'cors';
import 'dotenv/config';
import NodeID3 from 'node-id3';
import sharp from 'sharp';
import db from './database.js';
import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// === Security & Middleware ===
app.use(cors({ origin: '*' }));
app.use(express.json());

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
const adminSessions = new Map(); // In-memory session store

const requireAdminAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Authentication required.' });
    }
    const token = authHeader.split(' ')[1];
    if (!adminSessions.has(token)) {
        return res.status(401).json({ message: 'Invalid or expired session.' });
    }
    next();
};


// === Background Task Management ===
let backgroundTaskState = {
    status: 'idle',
    message: 'System is idle.',
    progress: { current: 0, total: 0 }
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
        
        backgroundTaskState = {
            status: 'enhancing_metadata',
            message: `Found ${unknownSongs.length} songs to enhance.`,
            progress: { current: 0, total: unknownSongs.length }
        };
        console.log(`[AI] Found ${unknownSongs.length} songs to process in batches.`);

        const BATCH_SIZE = 25;
        for (let i = 0; i < unknownSongs.length; i += BATCH_SIZE) {
            const batch = unknownSongs.slice(i, i + BATCH_SIZE);
            backgroundTaskState.message = `Enhancing metadata: Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`;
            console.log(`[AI] Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`);

            const songsToProcess = batch.map(song => ({
                id: song.id,
                title: song.title.replace(/official (video|audio|music video|lyric video)/i, '').trim()
            }));

            const systemInstruction = "You are an AI music archivist. Your task is to find metadata for a list of songs using Google Search. You MUST respond with ONLY a valid JSON array. Each object in the array must correspond to a song from the input and have three keys: `id` (the original ID provided), `artist`, and `album`. Do not include any other text, explanations, or markdown formatting like ```json. If you cannot find information for a song, the value for `artist` and `album` should be a string containing the word 'Unknown'.";
            const prompt = `Find metadata for the following songs:\n${JSON.stringify(songsToProcess)}`;

            try {
                const response = await ai.models.generateContent({
                    model: "gemini-2.5-flash",
                    contents: prompt,
                    config: {
                        tools: [{ googleSearch: {} }],
                        systemInstruction: systemInstruction,
                    },
                });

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
                    const originalSong = batch.find(s => s.id === id);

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
                     backgroundTaskState.progress.current++;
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
async function enhanceWithAITags() {
    if (!ai) return;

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
            backgroundTaskState = {
                status: 'tagging',
                message: `Found ${songsToProcess.length} untagged songs.`,
                progress: { current: 0, total: songsToProcess.length }
            };
        } else {
            backgroundTaskState.progress.total = songsToProcess.length;
        }

        console.log(`[AI Tagging] Found ${songsToProcess.length} songs to tag in batches.`);

        const ScoredValueSchema = {
            type: Type.OBJECT,
            properties: {
                value: { type: Type.STRING },
                score: { type: Type.NUMBER }
            },
            required: ['value', 'score']
        };

        const tagsSchema = {
            type: Type.OBJECT,
            properties: {
                genre: ScoredValueSchema,
                subGenre: ScoredValueSchema,
                moods: { type: Type.ARRAY, items: ScoredValueSchema },
                instruments: { type: Type.ARRAY, items: ScoredValueSchema },
                vocalStyle: ScoredValueSchema,
                era: ScoredValueSchema
            },
            required: ['genre', 'moods', 'instruments']
        };

        const BATCH_SIZE = 5;
        for (let i = 0; i < songsToProcess.length; i += BATCH_SIZE) {
            const batch = songsToProcess.slice(i, i + BATCH_SIZE);
            backgroundTaskState.message = `Tagging batch ${Math.floor(i / BATCH_SIZE) + 1} of ${Math.ceil(songsToProcess.length / BATCH_SIZE)}`;
            console.log(`[AI Tagging] Processing batch ${Math.floor(i / BATCH_SIZE) + 1}...`);

            for (const song of batch) {
                try {
                    // STEP 1: Research with Google Search
                    const researchSystemInstruction = "You are a music intelligence expert. For the given song, use Google Search to find detailed information including its lyrics, primary genre, sub-genre, mood, cultural context, specific instruments used (e.g., 'synthesizer', 'acoustic guitar'), vocal style (e.g., 'falsetto', 'operatic'), and the era it belongs to (e.g., '1980s'). Consolidate all this information into a single, comprehensive text summary. Do not use JSON or markdown.";
                    const researchPrompt = `Find information for the song "${song.title}" by "${song.artist}".`;
                    
                    const researchResponse = await ai.models.generateContent({
                        model: "gemini-2.5-flash",
                        contents: researchPrompt,
                        config: {
                            systemInstruction: researchSystemInstruction,
                            tools: [{ googleSearch: {} }],
                        }
                    });
                    const researchText = researchResponse.text;

                    // STEP 2: Format the text into structured JSON
                    const formatSystemInstruction = "You are a data formatting AI. Take the provided text summary about a song and format it into a JSON object that strictly adheres to the provided schema. Provide a confidence score from 0.0 to 1.0 for each value based on the provided text. If some information is missing, use a sensible default (e.g., 'instrumental' for vocalStyle if no vocals are mentioned) and assign a low score.";
                    const formatPrompt = `Format the following text into the required JSON structure:\n\n${researchText}`;

                    const formatResponse = await ai.models.generateContent({
                        model: "gemini-3.1-flash-lite",
                        contents: formatPrompt,
                        config: {
                            systemInstruction: formatSystemInstruction,
                            responseMimeType: "application/json",
                            responseSchema: tagsSchema,
                        }
                    });

                    let formattedJson;
                    try {
                        formattedJson = JSON.parse(formatResponse.text);
                    } catch (e) {
                         console.error(`[AI Tagging] Failed to parse JSON from formatting step for song ID ${song.id}. Response was: ${formatResponse.text}`);
                         throw new Error("Formatting step did not return valid JSON.");
                    }

                    await db.updateSongTags(song.id, JSON.stringify(formattedJson));
                    backgroundTaskState.progress.current++;
                    console.log(`[AI Tagging] Successfully tagged song ID ${song.id}: "${song.title}".`);

                } catch (error) {
                    console.error(`[AI Tagging] Error processing song ID ${song.id} ("${song.title}"):`, error.message);
                    backgroundTaskState.progress.current++; // Increment to avoid getting stuck
                }
            }

            // Pause between batches to avoid overwhelming the API
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    } catch (error) {
        console.error('[AI Tagging] A critical error occurred during the tagging process:', error);
    }
    console.log('[AI Tagging] Tagging process finished.');
}


async function runFullRetaggingTask() {
    if (backgroundTaskState.status !== 'idle') {
        console.log('[SYSTEM] Background task is already running. Skipping full re-tag.');
        return;
    }
    console.log('[SYSTEM] Starting full library re-tagging task...');
    backgroundTaskState = { status: 'retagging_all', message: 'Resetting all existing AI tags...', progress: { current: 0, total: 0 } };

    try {
        await db.resetAllAiTags();
        console.log('[SYSTEM] All AI tags and overrides have been wiped. Starting full tagging process.');
        backgroundTaskState.message = 'All tags reset. Starting re-analysis...';
        await enhanceWithAITags();
    } catch (error) {
        console.error('[SYSTEM] Error in full re-tagging task execution:', error);
    } finally {
        backgroundTaskState = { status: 'idle', message: 'System is idle.', progress: { current: 0, total: 0 } };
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
        backgroundTaskState = { status: 'idle', message: 'System is idle.', progress: { current: 0, total: 0 } };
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

        const res = await fetch(url, { headers: { 'User-Agent': userAgent } });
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
        const res = await fetch(searchUrl, { headers: { 'User-Agent': userAgent } });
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
    backgroundTaskState = { status: 'syncing', message: 'Connecting to Telegram...', progress: { current: 0, total: 1 } };
    
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const channelId = process.env.TELEGRAM_CHANNEL_ID;

    if (!botToken || !channelId) {
        console.error('[SYNC] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID in .env file.');
        return;
    }

    let offset = 0;

    try {
        let totalUpdates = 0;
        while (true) {
            backgroundTaskState.message = `Fetching updates... (found ${totalUpdates} new)`;
            const tgApiUrl = `https://api.telegram.org/bot${botToken}/getUpdates?offset=${offset}&limit=100&allowed_updates=["channel_post"]`;
            const response = await fetch(tgApiUrl);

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
                            resizedPicture = `data:image/jpeg;base64,${(await sharp(tags.image.imageBuffer).resize(200, 200, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer()).toString('base64')}`;
                        } catch(sharpError) {
                            console.warn(`[SYNC] Could not resize thumbnail for ${tags.title || audio.file_name}. Error:`, sharpError.message);
                        }
                    }

                    // Extract and resolve dynamic tags
                    const parsedTitle = tags?.title || audio.title || audio.file_name?.replace(/\.[^/.]+$/, "") || 'Unknown Title';
                    const parsedArtist = tags?.artist || audio.performer || 'Unknown Artist';
                    const parsedAlbum = tags?.album || 'Unknown Album';
                    const parsedDuration = audio.duration;

                    // Query LRCLIB for synced scrolling lyrics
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
    } catch (error) {
        console.error('[SYNC] A critical error occurred during sync:', error);
    }
    console.log('[SYNC] Synchronization process finished.');
}
function isTagOverridden(overrides, songId, tagValue) {
    const songOverrides = overrides.get(songId);
    return songOverrides && songOverrides.has(tagValue.toLowerCase());
}


// === API Routes ===

// --- Admin Routes (Secure) ---
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

app.post('/api/admin/login', (req, res) => {
    const { password } = req.body;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminPassword) {
        return res.status(500).json({ message: 'Admin password is not set on the server.' });
    }
    if (password === adminPassword) {
        const token = crypto.randomBytes(32).toString('hex');
        adminSessions.set(token, { loggedInAt: Date.now() });
        // Auto-clear session after 8 hours
        setTimeout(() => adminSessions.delete(token), 8 * 60 * 60 * 1000); 
        return res.status(200).json({ token });
    }
    return res.status(401).json({ message: 'Invalid password.' });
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


// --- Public API Routes ---
app.get('/api/telegram/files', async (req, res) => {
    try {
        const songs = await db.getAllSongs();
        res.json(songs);
    } catch (error) {
        res.status(500).send('Internal Server Error');
    }
});

app.post('/api/ai/feedback/remove-tag', async (req, res) => {
    const { songId, tag } = req.body;
    if (!songId || !tag) {
        return res.status(400).json({ error: 'songId and tag are required.' });
    }
    try {
        await db.addTagOverride(songId, tag);
        res.status(200).json({ message: 'Feedback received.' });
    } catch (error) {
        console.error('[API] Error saving tag override:', error);
        res.status(500).json({ error: 'Could not save feedback.' });
    }
});

app.get('/api/telegram/stream', async (req, res) => {
    const { file_id } = req.query;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!file_id || !botToken) {
        return res.status(400).send('Missing file_id or server misconfiguration.');
    }

    try {
        const getFileUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${file_id}`;
        const fileInfoResponse = await fetch(getFileUrl);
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
        const fetchOptions = range ? { headers: { 'Range': range } } : {};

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
        console.error(`[STREAM] Server error for file_id ${file_id}:`, error);
        if (!res.headersSent) res.status(500).send('Internal Server Error');
    }
});

app.post('/api/ai/search', async (req, res) => {
    if (!ai) return res.status(503).json({ error: 'AI service is not configured.' });
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Search prompt is required.' });

    try {
        const systemInstruction = "You are an AI search query interpreter for a music library. The user will provide a natural language query. Your task is to extract a list of relevant keywords or tags that can be used to search the library's metadata. The tags should cover genre, mood, instruments, era, etc. Respond with ONLY a valid JSON array of strings. Do not include any other text or markdown.";
        const tagResponse = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: prompt,
            config: {
                systemInstruction,
                responseMimeType: "application/json",
                responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
        });
        
        const searchTags = new Set(JSON.parse(tagResponse.text).map(tag => tag.toLowerCase()));
        if(searchTags.size === 0) return res.json([]);

        const allSongs = await db.getAllSongs();
        const tagOverrides = await db.getAllOverrides();
        const taggedSongs = allSongs.filter(s => s.ai_tags);

        const scoredSongs = taggedSongs.map(song => {
            let score = 0;
            try {
                const songTags = JSON.parse(song.ai_tags);

                const checkTag = (scoredValue) => {
                    if (!scoredValue || !scoredValue.value) return;
                    if (searchTags.has(scoredValue.value.toLowerCase())) {
                        score += scoredValue.score;
                    }
                };
                
                checkTag(songTags.genre);
                checkTag(songTags.subGenre);
                checkTag(songTags.vocalStyle);
                checkTag(songTags.era);
                if (songTags.moods) songTags.moods.forEach(checkTag);
                if (songTags.instruments) songTags.instruments.forEach(checkTag);

            } catch (e) { score = 0; }
            return { ...song, score };
        });

        const rankedSongs = scoredSongs.filter(s => s.score > 0.1).sort((a, b) => b.score - a.score);
        res.json(rankedSongs);

    } catch (error) {
        res.status(500).json({ error: "Failed to perform AI search." });
    }
});

app.post('/api/ai/recommendations', async (req, res) => {
    const { listeningHistory, relatedToTrackId } = req.body;
    const RECOMMENDATION_COUNT = 16;

    try {
        const allTracks = await db.getAllSongs();
        const allTracksMap = new Map(allTracks.map(t => [t.id, t]));
        const tagOverrides = await db.getAllOverrides();

        if (relatedToTrackId) {
            const sourceTrack = allTracksMap.get(relatedToTrackId);
            if (!sourceTrack || !sourceTrack.ai_tags) return res.json([]);
            
            const sourceTags = JSON.parse(sourceTrack.ai_tags);
            const otherTracks = allTracks.filter(t => t.id !== relatedToTrackId && t.ai_tags);

            const scoredTracks = otherTracks.map(track => {
                let score = 0;
                const trackTags = JSON.parse(track.ai_tags);

                if (track.artist === sourceTrack.artist) score += 20;
                if (track.album && track.album === sourceTrack.album) score += 10;
                
                if (sourceTags.genre?.value && trackTags.genre?.value && sourceTags.genre.value === trackTags.genre.value) {
                    score += 15 * ((sourceTags.genre.score + trackTags.genre.score) / 2);
                }
                if (sourceTags.subGenre?.value && trackTags.subGenre?.value && sourceTags.subGenre.value === trackTags.subGenre.value) {
                    score += 10 * ((sourceTags.subGenre.score + trackTags.subGenre.score) / 2);
                }
                 if (sourceTags.era?.value && trackTags.era?.value && sourceTags.era.value === trackTags.era.value) {
                    score += 5;
                }
                
                const sourceMoods = new Map(sourceTags.moods?.map(t => [t.value, t.score]) || []);
                trackTags.moods?.forEach(t => {
                    if (sourceMoods.has(t.value)) score += (t.score + sourceMoods.get(t.value));
                });

                return { ...track, score };
            }).filter(t => t.score > 0);
            
            return res.json(scoredTracks.sort((a, b) => b.score - a.score).slice(0, RECOMMENDATION_COUNT));

        } else if (listeningHistory && listeningHistory.length > 0) {
            const historyTracks = listeningHistory.map(id => allTracksMap.get(id)).filter(t => t && t.ai_tags);
            if (historyTracks.length === 0) return res.json([]);

            const tasteProfile = {
                artists: {},
                genres: {},
                subGenres: {},
                moods: {},
                eras: {},
                vocalStyles: {}
            };

            for (const track of historyTracks) {
                const trackTags = JSON.parse(track.ai_tags);
                tasteProfile.artists[track.artist] = (tasteProfile.artists[track.artist] || 0) + 1;
                
                const processTag = (profileKey, tag) => {
                    if (!tag || !tag.value || isTagOverridden(tagOverrides, track.id, tag.value)) return;
                    tasteProfile[profileKey][tag.value] = (tasteProfile[profileKey][tag.value] || 0) + tag.score;
                };

                processTag('genres', trackTags.genre);
                processTag('subGenres', trackTags.subGenre);
                processTag('eras', trackTags.era);
                processTag('vocalStyles', trackTags.vocalStyle);
                trackTags.moods?.forEach(t => processTag('moods', t));
            }
            
            const unheardTracks = allTracks.filter(t => !listeningHistory.includes(t.id) && t.ai_tags);

            const scoredTracks = unheardTracks.map(track => {
                let score = 0;
                const trackTags = JSON.parse(track.ai_tags);

                if (tasteProfile.artists[track.artist]) score += tasteProfile.artists[track.artist] * 10;
                
                const calculateScore = (profileKey, tag) => {
                    if (!tag || !tag.value || isTagOverridden(tagOverrides, track.id, tag.value)) return 0;
                    return (tasteProfile[profileKey][tag.value] || 0) * tag.score;
                };

                score += calculateScore('genres', trackTags.genre) * 2;
                score += calculateScore('subGenres', trackTags.subGenre) * 1.5;
                score += calculateScore('eras', trackTags.era);
                score += calculateScore('vocalStyles', trackTags.vocalStyle);
                trackTags.moods?.forEach(t => score += calculateScore('moods', t));

                return { ...track, score };
            }).filter(t => t.score > 0);

            return res.json(scoredTracks.sort((a, b) => b.score - a.score).slice(0, RECOMMENDATION_COUNT));
        } else {
            return res.status(400).json({ error: 'Request must include listeningHistory or relatedToTrackId.' });
        }
    } catch (error) {
        console.error('Error getting recommendations:', error);
        res.status(500).json({ error: "Failed to get AI recommendations." });
    }
});


// === Server Initialization ===
app.listen(PORT, async () => {
    console.log(`AuraBeat Backend is running on http://localhost:${PORT}`);
    console.log(`Admin panel available at http://localhost:${PORT}/admin`);
    await db.initDb();
    
    console.log('[INIT] Performing initial sync...');
    runSystemSyncAndTaggingTasks();
    
    const syncInterval = 5 * 60 * 1000;
    setInterval(() => {
        console.log(`[AUTO-SYNC] Triggering scheduled background sync.`);
        runSystemSyncAndTaggingTasks();
    }, syncInterval);
    
    console.log(`[INIT] Backend is ready. Automatic sync scheduled every ${syncInterval / 60000} minutes.`);
});
