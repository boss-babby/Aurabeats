
import { GoogleGenAI } from "@google/genai";

// Ensure API_KEY is available in the environment.
// Do not add UI for this. It's assumed to be pre-configured.
if (!process.env.API_KEY) {
    console.warn("API_KEY environment variable not set. AI features will be disabled.");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

export const generateImage = async (prompt: string): Promise<string> => {
    if (!process.env.API_KEY) throw new Error("API Key not configured.");
    
    try {
        const response = await ai.models.generateImages({
            model: 'imagen-3.0-generate-002',
            prompt: prompt,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/jpeg',
                aspectRatio: '1:1',
            },
        });

        if (response.generatedImages && response.generatedImages.length > 0) {
            return response.generatedImages[0].image.imageBytes;
        } else {
            throw new Error("No image was generated.");
        }
    } catch (error) {
        console.error("Error generating image with Gemini:", error);
        throw new Error("Failed to generate image.");
    }
};


export const analyzeLyrics = async (lyrics: string): Promise<string> => {
    if (!process.env.API_KEY) throw new Error("API Key not configured.");

    const systemInstruction = "You are a music expert. Analyze the provided song lyrics and provide a brief, insightful summary (2-3 sentences) about their meaning, mood, and potential story. Be concise and engaging.";

    try {
        const response = await ai.models.generateContent({
            model: "gemini-3.1-flash-lite",
            contents: `Here are the lyrics:\n\n${lyrics}`,
            config: {
                systemInstruction: systemInstruction,
            },
        });

        return response.text;
    } catch (error) {
        console.error("Error analyzing lyrics with Gemini:", error);
        throw new Error("Failed to analyze lyrics.");
    }
};
