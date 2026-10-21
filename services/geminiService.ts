import { BACKEND_URL } from '../constants';

/**
 * AI helpers now run on the backend.
 *
 * The Gemini key must never reach the browser: anything compiled into the bundle
 * (VITE_* / `process.env.API_KEY` via Vite `define`) is readable by every visitor.
 * These calls proxy through the backend, which holds API_KEY server-side.
 */

const postJson = async <T>(path: string, body: unknown): Promise<T> => {
    const response = await fetch(`${BACKEND_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error || `Request failed (${response.status})`);
    }
    return (await response.json()) as T;
};

export const generateImage = async (prompt: string): Promise<string> => {
    const { image } = await postJson<{ image: string }>('/api/ai/generate-image', { prompt });
    if (!image) throw new Error('Failed to generate image.');
    return image;
};

export const analyzeLyrics = async (lyrics: string): Promise<string> => {
    const { analysis } = await postJson<{ analysis: string }>('/api/ai/analyze-lyrics', { lyrics });
    return analysis;
};
