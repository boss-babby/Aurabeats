import { useLocalStorage } from './useLocalStorage';
import { useCallback } from 'react';

const MAX_HISTORY_LENGTH = 100;

export function useListeningHistory(): [string[], (trackId: string) => void] {
    const [history, setHistory] = useLocalStorage<string[]>('listeningHistory', []);

    const addTrackToHistory = useCallback((trackId: string) => {
        setHistory(prevHistory => {
            // Remove the track if it already exists to move it to the front.
            const filteredHistory = prevHistory.filter(id => id !== trackId);
            // Add the new trackId to the beginning and trim the history.
            const newHistory = [trackId, ...filteredHistory];
            return newHistory.slice(0, MAX_HISTORY_LENGTH);
        });
    }, [setHistory]);

    return [history, addTrackToHistory];
}
