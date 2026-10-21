import { Track } from '../types';
import { BACKEND_URL } from '../constants';
import { resolveAssetUrl } from './libraryService';

const normalize = (tracks: Track[]): Track[] => tracks.map(t => ({ ...t, picture: resolveAssetUrl(t.picture) ?? null }));


/**
 * Fetches general recommendations from the backend based on listening history.
 * @param listeningHistory - An array of track IDs the user has listened to.
 * @returns A promise that resolves to an array of recommended tracks.
 */
export const getGeneralRecommendations = async (listeningHistory: string[]): Promise<Track[]> => {
    if (listeningHistory.length === 0) {
        return [];
    }
    
    try {
        const response = await fetch(`${BACKEND_URL}/api/ai/recommendations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ listeningHistory }),
        });
        if (!response.ok) {
            console.error('Failed to fetch general recommendations');
            return [];
        }
        return normalize(await response.json());
    } catch (error) {
        console.error('Error fetching general recommendations:', error);
        return [];
    }
};

/**
 * Fetches tracks related to a specific source track from the backend.
 * @param sourceTrackId - The ID of the track to find related music for.
 * @returns A promise that resolves to an array of related tracks.
 */
export const getRelatedTracks = async (sourceTrackId: string): Promise<Track[]> => {
    try {
        const response = await fetch(`${BACKEND_URL}/api/ai/recommendations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ relatedToTrackId: sourceTrackId }),
        });
        if (!response.ok) {
            console.error('Failed to fetch related tracks');
            return [];
        }
        return normalize(await response.json());
    } catch (error) {
        console.error('Error fetching related tracks:', error);
        return [];
    }
};
