import { useLocalStorage } from './useLocalStorage';
import { useCallback } from 'react';

const MAX_HISTORY_LENGTH = 15;

type UseSearchHistoryReturn = [
    string[],
    (query: string) => void,
    (query: string) => void,
    () => void
];

export function useSearchHistory(): UseSearchHistoryReturn {
    const [history, setHistory] = useLocalStorage<string[]>('searchHistory', []);

    const addSearchQuery = useCallback((query: string) => {
        if (!query.trim()) return;
        
        setHistory(prevHistory => {
            const newHistory = prevHistory.filter(item => item.toLowerCase() !== query.toLowerCase());
            newHistory.unshift(query);
            return newHistory.slice(0, MAX_HISTORY_LENGTH);
        });
    }, [setHistory]);

    const removeSearchQuery = useCallback((query: string) => {
        setHistory(prevHistory => prevHistory.filter(item => item !== query));
    }, [setHistory]);

    const clearSearchHistory = useCallback(() => {
        setHistory([]);
    }, [setHistory]);

    return [history, addSearchQuery, removeSearchQuery, clearSearchHistory];
}
