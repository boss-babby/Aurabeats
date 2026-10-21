import { Track } from '../types';
import { BACKEND_URL } from '../constants';

/**
 * Resolve a backend-relative asset path (e.g. "/api/telegram/cover/xyz")
 * into an absolute URL the browser can load.
 */
export const resolveAssetUrl = (value?: string | null): string | undefined => {
    if (!value) return undefined;
    if (/^(https?:|data:|blob:)/i.test(value)) return value;
    if (value.startsWith('/')) return `${BACKEND_URL}${value}`;
    return value;
};

/**
 * Fetches the lite track list (no base64 covers, no lyrics) for the initial load.
 * Covers come back as small, cacheable URLs and lyrics are fetched on demand.
 */
export const getChannelFiles = async (): Promise<Track[]> => {
    const response = await fetch(`${BACKEND_URL}/api/telegram/files?lite=1`);

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch files from backend: ${response.status} ${errorText}`);
    }

    const files: (Omit<Track, 'id'> & { id: string; picture?: string | null })[] = await response.json();
    return files.map(file => ({
        ...file,
        id: file.id || (file as any).file_id,
        picture: resolveAssetUrl(file.picture),
    })) as Track[];
};

/**
 * Lazily loads the heavy fields (lyrics) for a single track.
 */
export const getTrackDetails = async (id: string): Promise<Partial<Track> | null> => {
    try {
        const response = await fetch(`${BACKEND_URL}/api/telegram/songs/${encodeURIComponent(id)}`);
        if (!response.ok) return null;
        const song = await response.json();
        return {
            ...song,
            picture: resolveAssetUrl(song.picture),
        };
    } catch {
        return null;
    }
};
