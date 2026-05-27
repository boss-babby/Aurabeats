import { Track } from '../types';
import { BACKEND_URL } from '../constants';

/**
 * Performs an AI-powered search by sending a natural language prompt to the backend.
 * The backend will interpret the prompt, find relevant songs based on AI tags, and return a ranked list.
 * @param prompt - The user's natural language search query.
 * @returns A promise that resolves to an array of Track objects.
 */
export const aiSearch = async (prompt: string): Promise<Track[]> => {
    const response = await fetch(`${BACKEND_URL}/api/ai/search`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt }),
    });

    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `AI Search failed with status: ${response.status}`);
    }

    return await response.json();
};
