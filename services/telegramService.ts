import { Track } from '../types';
import { BACKEND_URL } from '../constants';

/**
 * Fetches the list of cached tracks from the backend for the initial load.
 * @returns A promise that resolves to an array of Track objects.
 */
export const getChannelFiles = async (): Promise<Track[]> => {
    const response = await fetch(`${BACKEND_URL}/api/telegram/files`);

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch files from backend: ${response.status} ${errorText}`);
    }

    const files: (Omit<Track, 'id'> & { file_id: string })[] = await response.json();
    
    // The backend provides file_id, which we use as the unique ID for the track.
    return files.map(file => ({
        ...file,
        id: file.file_id, 
    }));
};


/**
 * Triggers a manual sync on the backend and fetches the updated list of tracks.
 * Use this for the "Sync" button.
 * @returns A promise that resolves to an array of Track objects.
 */
export const triggerSyncAndFetch = async (): Promise<Track[]> => {
    const response = await fetch(`${BACKEND_URL}/api/telegram/sync`, {
        method: 'POST'
    });
     if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to sync files from backend: ${response.status} ${errorText}`);
    }

    const files: (Omit<Track, 'id'> & { file_id: string })[] = await response.json();
    
    return files.map(file => ({
        ...file,
        id: file.file_id, 
    }));
}