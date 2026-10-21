/**
 * Pure string helpers shared by the sync pipeline and search.
 * Kept dependency-free so they can be unit-tested (P2-4).
 */

// Remove clearly non-title bracketed qualifiers, keep legitimate ones like "(Remastered)" or "(feat. X)"
export function normalizeTitleForSearch(raw) {
    if (!raw) return raw;
    let t = raw;
    t = t.replace(/\s*[\[\(]\s*(official\s+)?(video|audio|music\s+video|lyric\s+video|visualizer|4k|hd)\s*[\]\)]\s*/gi, ' ');
    t = t.replace(/\s{2,}/g, ' ').trim();
    return t;
}

export const normalizeKey = (value) => (value || '').trim().toLowerCase();

export const isUnknown = (value) => normalizeKey(value).includes('unknown');
