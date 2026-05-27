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
    return await response.json();
};
