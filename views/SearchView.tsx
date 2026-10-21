import React, { useState, useMemo } from 'react';
import { Track, Album, Artist, AppView, UserPlaylist } from '../types';
import { Search, Bot, Loader2, ListPlus, X, Save, History } from 'lucide-react';
import { TrackList } from '../components/TrackList';
import { ContentGrid } from '../components/ContentGrid';
import { AlbumCard } from '../components/AlbumCard';
import { ArtistCard } from '../components/ArtistCard';
import { aiSearch } from '../services/aiService';
import { motion, AnimatePresence } from 'framer-motion';

interface SearchViewProps {
    tracks: Track[];
    albums: { [name: string]: Album };
    artists: { [name: string]: Artist };
    setView: (view: AppView) => void;
    allPlaylists: UserPlaylist[];
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
    createPlaylist: (name: string, trackIds: string[]) => void;
    searchHistory: string[];
    addSearchQuery: (query: string) => void;
    removeSearchQuery: (query: string) => void;
    clearSearchHistory: () => void;
    query: string;
    setQuery: (q: string) => void;
    aiQuery: string;
    setAiQuery: (q: string) => void;
}

type SearchMode = 'standard' | 'ai';

export const SearchView: React.FC<SearchViewProps> = (props) => {
    const { 
        tracks, albums, artists, setView, 
        allPlaylists, addTrackToPlaylist, createPlaylist,
        searchHistory, addSearchQuery, removeSearchQuery, clearSearchHistory,
        query, setQuery, aiQuery, setAiQuery
    } = props;

    const [searchMode, setSearchMode] = useState<SearchMode>('standard');
    
    const [aiResults, setAiResults] = useState<Track[]>([]);
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
    const [playlistName, setPlaylistName] = useState('');

    const filteredResults = useMemo<{ tracks: Track[]; albums: Album[]; artists: Artist[] }>(() => {
        if (!query) return { tracks: [], albums: [], artists: [] };
        const lowerCaseQuery = query.toLowerCase();
        return {
            tracks: tracks.filter(t => t.title.toLowerCase().includes(lowerCaseQuery) || t.artist.toLowerCase().includes(lowerCaseQuery)),
            albums: Object.values<Album>(albums).filter(a => a.name.toLowerCase().includes(lowerCaseQuery) || a.artist.toLowerCase().includes(lowerCaseQuery)),
            artists: Object.values<Artist>(artists).filter(a => a.name.toLowerCase().includes(lowerCaseQuery)),
        };
    }, [query, tracks, albums, artists]);
    
    const handleStandardSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if(query.trim()) {
            addSearchQuery(query);
        }
    };

    const handleAiSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!aiQuery.trim()) return;

        addSearchQuery(aiQuery);
        setIsAiLoading(true);
        setAiError(null);
        setAiResults([]);
        try {
            const results = await aiSearch(aiQuery);
            setAiResults(results);
        } catch (error) {
            setAiError(error instanceof Error ? error.message : "An unknown error occurred.");
        } finally {
            setIsAiLoading(false);
        }
    };
    
    const handleCreatePlaylist = () => {
        if (!playlistName.trim() || aiResults.length === 0) return;
        createPlaylist(playlistName, aiResults.map(t => t.id));
        setIsCreatingPlaylist(false);
        setPlaylistName('');
    };
    
    const handleHistoryClick = (historyQuery: string) => {
        if (searchMode === 'standard') {
            setQuery(historyQuery);
            addSearchQuery(historyQuery);
        } else {
            setAiQuery(historyQuery);
            // Manually trigger search for AI mode
            const e = new Event('submit', { bubbles: true, cancelable: true });
            const form = document.getElementById('ai-search-form');
            if(form) {
                // We need to set the value of the input before dispatching the event
                const input = form.querySelector('input');
                if(input) input.value = historyQuery;
                form.dispatchEvent(e);
            }
        }
    }

    const SearchModeToggle = () => (
        <div className="flex justify-center mb-6">
            <div className="flex p-1 bg-black/20 rounded-full border border-[var(--c-glass-border)]">
                <button onClick={() => setSearchMode('standard')} className={`px-6 py-2 rounded-full text-sm font-semibold transition-colors relative ${searchMode === 'standard' ? 'text-white' : 'text-[var(--c-text-secondary)] hover:text-white'}`}>
                    {searchMode === 'standard' && <motion.div layoutId="search-mode-active" className="absolute inset-0 bg-[var(--c-primary)] rounded-full -z-10" />}
                    Standard
                </button>
                <button onClick={() => setSearchMode('ai')} className={`flex items-center gap-2 px-6 py-2 rounded-full text-sm font-semibold transition-colors relative ${searchMode === 'ai' ? 'text-white' : 'text-[var(--c-text-secondary)] hover:text-white'}`}>
                    {searchMode === 'ai' && <motion.div layoutId="search-mode-active" className="absolute inset-0 bg-[var(--c-primary)] rounded-full -z-10" />}
                    <Bot size={16} /> AI Assistant
                </button>
            </div>
        </div>
    );

    const SearchHistory = () => (
        <AnimatePresence>
            {searchHistory.length > 0 && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mb-8">
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-sm font-bold text-[var(--c-text-secondary)]">RECENT SEARCHES</h3>
                        <button onClick={clearSearchHistory} className="text-xs font-bold text-[var(--c-text-secondary)] hover:text-[var(--c-primary)]">CLEAR</button>
                    </div>
                    <ul className="flex flex-wrap gap-2">
                        {searchHistory.map((item, index) => (
                            <motion.li key={index} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                                <div className="flex items-center gap-1 bg-white/10 rounded-full group">
                                    <button onClick={() => handleHistoryClick(item)} className="px-3 py-1 text-sm hover:text-[var(--c-primary)] transition-colors">{item}</button>
                                    <button onClick={() => removeSearchQuery(item)} className="pr-2 text-[var(--c-text-secondary)] opacity-50 group-hover:opacity-100 hover:!opacity-100 hover:text-white">
                                        <X size={14} />
                                    </button>
                                </div>
                            </motion.li>
                        ))}
                    </ul>
                </motion.div>
            )}
        </AnimatePresence>
    );

    const noResults = query && filteredResults.tracks.length === 0 && filteredResults.albums.length === 0 && filteredResults.artists.length === 0;

    return (
        <div className="p-4 md:p-8">
            <SearchModeToggle />
            
            <AnimatePresence mode="wait">
                <motion.div key={searchMode} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                {searchMode === 'standard' ? (
                    <div>
                        <form onSubmit={handleStandardSearch} className="relative mb-4">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--c-text-secondary)]" />
                            <input type="text" placeholder="Search for songs, albums, or artists..." value={query} onChange={(e) => setQuery(e.target.value)} className="w-full bg-black/40 rounded-full py-4 pl-12 pr-4 text-lg border-2 border-transparent focus:border-[var(--c-primary)] focus:outline-none" />
                        </form>

                        {!query && <SearchHistory />}

                        {query && (
                            <div>
                                {filteredResults.tracks.length > 0 && (
                                    <section className="mb-12">
                                        <h2 className="text-2xl font-semibold mb-4">Top Results</h2>
                                        <TrackList tracks={filteredResults.tracks.slice(0, 5)} allPlaylists={allPlaylists} addTrackToPlaylist={addTrackToPlaylist} />
                                    </section>
                                )}
                                {filteredResults.albums.length > 0 && (
                                    <section className="mb-12">
                                        <h2 className="text-2xl font-semibold mb-4">Albums</h2>
                                        <ContentGrid>
                                            {filteredResults.albums.map(album => <AlbumCard key={album.name} album={album} onClick={() => setView({ type: 'album', id: album.name })} />)}
                                        </ContentGrid>
                                    </section>
                                )}
                                {filteredResults.artists.length > 0 && (
                                    <section>
                                        <h2 className="text-2xl font-semibold mb-4">Artists</h2>
                                        <ContentGrid>
                                            {filteredResults.artists.map(artist => <ArtistCard key={artist.name} artist={artist} onClick={() => setView({ type: 'artist', id: artist.name })} />)}
                                        </ContentGrid>
                                    </section>
                                )}
                                {noResults && (
                                    <div className="text-center p-8">
                                        <p className="text-lg">No results for "{query}"</p>
                                        <p className="text-[var(--c-text-secondary)]">Check your spelling or try the AI Assistant.</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <div>
                         <form id="ai-search-form" onSubmit={handleAiSearch} className="flex gap-4 mb-4">
                             <input type="text" placeholder="Ask for songs, moods, or genres..." value={aiQuery} onChange={(e) => setAiQuery(e.target.value)} className="flex-grow bg-black/40 rounded-full py-4 px-6 text-lg border-2 border-transparent focus:border-[var(--c-primary)] focus:outline-none" />
                             <button type="submit" className="bg-[var(--c-primary)] text-white font-bold px-8 rounded-full flex items-center gap-2" disabled={isAiLoading}>
                                {isAiLoading ? <Loader2 className="animate-spin"/> : <Search />}
                                Search
                            </button>
                        </form>
                        
                        {!aiQuery && <SearchHistory />}
                        
                        {isAiLoading && (
                            <div className="flex flex-col items-center justify-center text-center p-8">
                                <Loader2 size={48} className="animate-spin text-[var(--c-primary)]" />
                                <p className="mt-4 text-lg font-semibold">AI is thinking...</p>
                                <p className="text-[var(--c-text-secondary)]">Finding the perfect tracks for you.</p>
                            </div>
                        )}
                        
                        {aiError && (
                            <div className="text-center p-8 bg-red-500/10 border border-red-500/30 rounded-lg">
                                <p className="font-bold text-red-400">An error occurred</p>
                                <p className="text-red-400/80">{aiError}</p>
                            </div>
                        )}

                        {!isAiLoading && aiResults.length > 0 && (
                            <div>
                                <div className="flex justify-between items-center mb-4">
                                    <h2 className="text-2xl font-semibold">AI Suggestions</h2>
                                    {!isCreatingPlaylist && (
                                        <button onClick={() => setIsCreatingPlaylist(true)} className="flex items-center gap-2 text-sm bg-white/10 px-4 py-2 rounded-full hover:bg-white/20">
                                            <ListPlus size={16}/> Create Playlist from Results
                                        </button>
                                    )}
                                </div>
                                <AnimatePresence>
                                {isCreatingPlaylist && (
                                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex gap-2 mb-4 overflow-hidden">
                                        <input type="text" placeholder="New playlist name..." value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} className="flex-grow bg-black/40 rounded-full py-2 px-4 border-2 border-transparent focus:border-[var(--c-primary)] focus:outline-none" />
                                        <button onClick={handleCreatePlaylist} className="bg-green-500 text-white font-bold p-2 rounded-full"><Save/></button>
                                        <button onClick={() => setIsCreatingPlaylist(false)} className="bg-red-500 text-white font-bold p-2 rounded-full"><X/></button>
                                    </motion.div>
                                )}
                                </AnimatePresence>
                                <TrackList tracks={aiResults} allPlaylists={allPlaylists} addTrackToPlaylist={addTrackToPlaylist} />
                            </div>
                        )}
                        {!isAiLoading && !aiError && aiResults.length === 0 && aiQuery && (
                            <div className="text-center p-8">
                                <p className="text-lg">No results found for your query.</p>
                                <p className="text-[var(--c-text-secondary)]">Try being more or less specific.</p>
                            </div>
                        )}
                    </div>
                )}
                </motion.div>
            </AnimatePresence>
        </div>
    );
};