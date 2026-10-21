/**
 * Smart deduplication algorithm (pure, unit-testable).
 * Groups songs by title + artist, sub-groups by duration (±3s), and keeps the
 * richest-metadata copy in each sub-group.
 */
const norm = (str) => (str || '').trim().toLowerCase();

export const DURATION_TOLERANCE_SEC = 3;

export function dedupeScore(song) {
    let score = 0;
    if (song.ai_tags) score += 1000;
    if (song.lyrics && String(song.lyrics).trim().length > 0) score += 100;
    if (song.picture && String(song.picture).trim().length > 0) score += 10;
    return score;
}

export function findDuplicates(songs) {
    const groups = {};
    const toKeep = new Set();
    const toDelete = [];

    for (const song of songs) {
        const key = `${norm(song.artist)} - ${norm(song.title)}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(song);
    }

    for (const groupSongs of Object.values(groups)) {
        if (groupSongs.length <= 1) {
            groupSongs.forEach(s => toKeep.add(s.id));
            continue;
        }

        // Sub-group by duration tolerance (anchored on the first member of each sub-group)
        const subgroups = [];
        for (const song of groupSongs) {
            const duration = Number(song.duration) || 0;
            const matched = subgroups.find(sg => Math.abs((Number(sg[0].duration) || 0) - duration) <= DURATION_TOLERANCE_SEC);
            if (matched) matched.push(song);
            else subgroups.push([song]);
        }

        for (const sg of subgroups) {
            if (sg.length === 1) {
                toKeep.add(sg[0].id);
                continue;
            }
            // Stable ordering: highest metadata score wins, ties keep the first seen
            const scored = sg.map((song, index) => ({ song, score: dedupeScore(song), index }));
            scored.sort((a, b) => (b.score - a.score) || (a.index - b.index));
            const survivor = scored[0].song;
            toKeep.add(survivor.id);
            for (let i = 1; i < scored.length; i++) {
                toDelete.push({ duplicate: scored[i].song, survivor });
            }
        }
    }

    return { toDelete, totalUnique: toKeep.size };
}
