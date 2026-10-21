/**
 * MusicBrainz free metadata enrichment (P1-12).
 * No API key required — covers 80-90% of enrichment needs, Gemini as fallback.
 * Respects MusicBrainz rate limit: 1 req/sec (User-Agent required).
 */
import fetch from 'node-fetch';

const UA = 'AuraBeat/2.0.0 ( https://github.com/boss-babby/Aurabeats )';
let lastCall = 0;

async function throttledFetch(url) {
    const elapsed = Date.now() - lastCall;
    if (elapsed < 1100) await new Promise(r => setTimeout(r, 1100 - elapsed));
    lastCall = Date.now();
    return fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
}

/**
 * Try to resolve artist/album via MusicBrainz Recording search.
 * Returns { artist, album } or null if not found.
 */
export async function fetchMusicBrainzMetadata(title, artistHint) {
    const cleanTitle = (title || '').replace(/\(.*?\)|\[.*?\]/g, '').trim();
    const cleanArtist = (artistHint || '').trim();
    if (!cleanTitle || cleanTitle.toLowerCase() === 'unknown title') return null;

    try {
        // Search recordings: title + artist
        let query = `recording:"${cleanTitle.replace(/"/g, '\\"')}"`;
        if (cleanArtist && !cleanArtist.toLowerCase().includes('unknown')) {
            query += ` AND artist:"${cleanArtist.replace(/"/g, '\\"')}"`;
        }
        const url = `https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(query)}&fmt=json&limit=5`;
        const res = await throttledFetch(url);
        if (!res.ok) return null;
        const data = await res.json();
        const rec = data.recordings?.[0];
        if (!rec) return null;

        const resolvedArtist = rec['artist-credit']?.[0]?.name || rec['artist-credit']?.[0]?.artist?.name || null;
        const resolvedAlbum = rec.releases?.[0]?.title || null;

        if (!resolvedArtist && !resolvedAlbum) return null;
        return {
            artist: resolvedArtist || cleanArtist,
            album: resolvedAlbum || 'Unknown Album',
            score: rec.score ?? null,
        };
    } catch (e) {
        console.warn(`[MusicBrainz] lookup failed for "${cleanTitle}":`, e.message);
        return null;
    }
}

/**
 * Resolve tags/genre from MusicBrainz + Cover Art Archive (optional).
 * Returns { genre, era } hints or null.
 */
export async function fetchMusicBrainzTags(title, artistHint) {
    // Lightweight: reuse same search but extract tags if present
    // Full genre requires release lookup — kept minimal for now
    return null;
}
