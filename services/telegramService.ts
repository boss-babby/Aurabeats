import { Track } from '../types';
import { BACKEND_URL } from '../constants';
import { resolveAssetUrl } from './libraryService';

/**
 * Fetches the lite list of cached tracks from the backend.
 * Covers arrive as cacheable URLs; lyrics are hydrated on demand.
 */
export const getChannelFiles = async (): Promise<Track[]> => {
    const response = await fetch(`${BACKEND_URL}/api/telegram/files?lite=1`);

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch files from backend: ${response.status} ${errorText}`);
    }

    const files: (Omit<Track, 'id'> & { id?: string; file_id?: string; picture?: string | null })[] = await response.json();

    return files.map(file => ({
        ...file,
        id: file.id || file.file_id || '',
        picture: resolveAssetUrl(file.picture) ?? null,
    })) as Track[];
};

/**
 * Returns the refreshed lite list for the "Sync" button.
 * Library syncing itself runs on a schedule (or from the admin panel) —
 * the public API deliberately exposes no unauthenticated sync trigger.
 */
export const triggerSyncAndFetch = async (): Promise<Track[]> => getChannelFiles();
