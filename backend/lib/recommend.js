/**
 * Recommendation + tag-search scoring (pure functions, unit-testable).
 * Extracted from server.js so behaviour can be covered by tests (P2-4).
 */

export function parseTags(value) {
    if (value == null) return null;
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return null; }
}

/** True when this song's tag was explicitly rejected by the user. */
export function isTagOverridden(overrides, songId, tagValue) {
    const songOverrides = overrides?.get?.(songId);
    return !!songOverrides && songOverrides.has(String(tagValue).toLowerCase());
}

/** Score songs against a set of search tags produced by the AI interpreter. */
export function scoreBySearchTags(songs, searchTags) {
    const tags = searchTags instanceof Set ? searchTags : new Set(searchTags || []);
    const scored = [];
    for (const song of songs) {
        const songTags = parseTags(song.ai_tags);
        if (!songTags) continue;
        let score = 0;
        const checkTag = (scoredValue) => {
            if (!scoredValue || !scoredValue.value) return;
            if (tags.has(String(scoredValue.value).toLowerCase())) score += Number(scoredValue.score) || 0;
        };
        checkTag(songTags.genre);
        checkTag(songTags.subGenre);
        checkTag(songTags.vocalStyle);
        checkTag(songTags.era);
        if (Array.isArray(songTags.moods)) songTags.moods.forEach(checkTag);
        if (Array.isArray(songTags.instruments)) songTags.instruments.forEach(checkTag);
        if (score > 0.1) scored.push({ ...song, score });
    }
    return scored.sort((a, b) => b.score - a.score);
}

/** "More like this" — similarity to a single source track. */
export function scoreRelatedTracks(allTracks, sourceTrackId, limit = 16) {
    const sourceTrack = allTracks.find(t => t.id === sourceTrackId);
    const sourceTags = parseTags(sourceTrack?.ai_tags);
    if (!sourceTrack || !sourceTags) return [];

    const scored = [];
    for (const track of allTracks) {
        if (track.id === sourceTrackId) continue;
        const trackTags = parseTags(track.ai_tags);
        if (!trackTags) continue;

        let score = 0;
        if (track.artist === sourceTrack.artist) score += 20;
        if (track.album && track.album === sourceTrack.album) score += 10;

        if (sourceTags.genre?.value && trackTags.genre?.value && sourceTags.genre.value === trackTags.genre.value) {
            score += 15 * (((Number(sourceTags.genre.score) || 0) + (Number(trackTags.genre.score) || 0)) / 2);
        }
        if (sourceTags.subGenre?.value && trackTags.subGenre?.value && sourceTags.subGenre.value === trackTags.subGenre.value) {
            score += 10 * (((Number(sourceTags.subGenre.score) || 0) + (Number(trackTags.subGenre.score) || 0)) / 2);
        }
        if (sourceTags.era?.value && trackTags.era?.value && sourceTags.era.value === trackTags.era.value) {
            score += 5;
        }
        const sourceMoods = new Map((sourceTags.moods || []).map(t => [t.value, Number(t.score) || 0]));
        for (const t of trackTags.moods || []) {
            if (sourceMoods.has(t.value)) score += (Number(t.score) || 0) + sourceMoods.get(t.value);
        }

        if (score > 0) scored.push({ ...track, score });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Build a taste profile from listening history. */
export function buildTasteProfile(historyTracks, overrides) {
    const profile = {
        artists: {}, genres: {}, subGenres: {}, moods: {}, eras: {}, vocalStyles: {},
    };
    for (const track of historyTracks) {
        const tags = parseTags(track.ai_tags);
        if (!tags) continue;
        profile.artists[track.artist] = (profile.artists[track.artist] || 0) + 1;

        const processTag = (key, tag) => {
            if (!tag || !tag.value) return;
            if (isTagOverridden(overrides, track.id, tag.value)) return;
            const weight = Number(tag.score) || 0;
            profile[key][tag.value] = (profile[key][tag.value] || 0) + weight;
        };
        processTag('genres', tags.genre);
        processTag('subGenres', tags.subGenre);
        processTag('eras', tags.era);
        processTag('vocalStyles', tags.vocalStyle);
        if (Array.isArray(tags.moods)) tags.moods.forEach(t => processTag('moods', t));
    }
    return profile;
}

/** Rank unheard tracks against a taste profile. */
export function scoreByTasteProfile(allTracks, historyIds, overrides, limit = 16) {
    const historySet = new Set(historyIds || []);
    const historyTracks = allTracks.filter(t => historySet.has(t.id));
    const profile = buildTasteProfile(historyTracks, overrides);
    const scored = [];

    for (const track of allTracks) {
        if (historySet.has(track.id)) continue;
        const tags = parseTags(track.ai_tags);
        if (!tags) continue;

        let score = 0;
        if (profile.artists[track.artist]) score += profile.artists[track.artist] * 10;

        const calc = (key, tag) => {
            if (!tag || !tag.value) return 0;
            if (isTagOverridden(overrides, track.id, tag.value)) return 0;
            return (profile[key][tag.value] || 0) * (Number(tag.score) || 0);
        };
        score += calc('genres', tags.genre) * 2;
        score += calc('subGenres', tags.subGenre) * 1.5;
        score += calc('eras', tags.era);
        score += calc('vocalStyles', tags.vocalStyle);
        for (const t of tags.moods || []) score += calc('moods', t);

        if (score > 0) scored.push({ ...track, score });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}
