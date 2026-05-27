import { BACKEND_URL } from '../constants';

/**
 * Sends feedback to the backend to remove an incorrect AI-generated tag for a song.
 * This is part of the non-destructive override system.
 * @param songId - The ID of the song.
 * @param tag - The tag string to be removed.
 */
export const removeAiTag = async (songId: string, tag: string): Promise<void> => {
    const response = await fetch(`${BACKEND_URL}/api/ai/feedback/remove-tag`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ songId, tag }),
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `Failed to send feedback: ${response.status}`);
    }
};
