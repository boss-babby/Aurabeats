import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { PlayerContextProvider } from './contexts/PlayerContext';
import { ThemeContextProvider } from './contexts/ThemeContext';
import { Sidebar } from './components/Sidebar';
import { Track, Artist, Album, UserPlaylist, AppView, VisualizerStyle, StructuredAiTags } from './types';
import { parseMediaFile } from './services/mediaTagService';
import { generateImage, analyzeLyrics } from './services/geminiService';
import { Intro } from './components/Intro';
import { AnimatePresence, motion } from 'framer-motion';
import { ParticleBackground } from './components/ParticleBackground';
import { processTracks } from './services/musicService';
import { HomeView } from './views/HomeView';
import { AlbumView } from './views/AlbumView';
import { ArtistView } from './views/ArtistView';
import { SearchView } from './views/SearchView';
import { PlaylistView } from './views/PlaylistView';
import { LibraryView } from './views/LibraryView';
import { PlayerBar } from './components/PlayerBar';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useListeningHistory } from './hooks/useListeningHistory';
import { Player } from './components/Player';
import { AudioVisualizer } from './components/AudioVisualizer';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingMobile } from './components/NowPlayingMobile';
import { Header } from './components/Header';
import { SettingsView } from './views/SettingsView';
import { AllSongsView } from './views/AllSongsView';
import { AlbumsView } from './views/AlbumsView';
import { ArtistsView } from './views/ArtistsView';
import { RecommendationsView } from './views/RecommendationsView';
import { useSearchHistory } from './hooks/useSearchHistory';
import { getChannelFiles, getTrackDetails } from './services/libraryService';
import { removeAiTag } from './services/feedbackService';

const AppUI: React.FC<{
    currentView: AppView;
    navigate: (view: AppView) => void;
    handleBack: () => void;
    canGoBack: boolean;
    tracks: Track[];
    artists: { [name: string]: Artist };
    albums: { [name: string]: Album };
    userPlaylists: UserPlaylist[];
    fileInputRef: React.RefObject<HTMLInputElement>;
    handleFileUpload: (files: FileList | null) => void;
    triggerFileUpload: () => void;
    createPlaylist: (name: string, trackIds?: string[]) => void;
    deletePlaylist: (id: string) => void;
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
    removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
    visualizerStyle: VisualizerStyle;
    setVisualizerStyle: (style: VisualizerStyle) => void;
    showVisualizer: boolean;
    setShowVisualizer: (show: boolean) => void;
    handleGenerateArt: () => void;
    isGeneratingArt: boolean;
    handleAnalyzeLyrics: () => void;
    isAnalyzingLyrics: boolean;
    lyricAnalysis: string | null;
    isMobileNowPlayingOpen: boolean;
    setIsMobileNowPlayingOpen: (isOpen: boolean) => void;
    isMobileSidebarOpen: boolean;
    setIsMobileSidebarOpen: (isOpen: boolean) => void;
    listeningHistory: string[];
    lastPlayedTrack: Track | null;
    searchHistory: string[];
    addSearchQuery: (query: string) => void;
    removeSearchQuery: (query: string) => void;
    clearSearchHistory: () => void;
    searchViewQuery: string;
    setSearchViewQuery: (query: string) => void;
    searchViewAiQuery: string;
    setSearchViewAiQuery: (query: string) => void;
    handleRemoveTag: (songId: string, tagToRemove: string) => void;
}> = (props) => {
    
    const renderView = () => {
        const view = props.currentView;
        switch (view.type) {
            case 'home':
                return <HomeView 
                    setView={props.navigate} 
                    listeningHistory={props.listeningHistory}
                    lastPlayedTrack={props.lastPlayedTrack}
                />;
            case 'album':
                const album = props.albums[view.id];
                return album ? <AlbumView album={album} allPlaylists={props.userPlaylists} addTrackToPlaylist={props.addTrackToPlaylist} /> : <HomeView setView={props.navigate} listeningHistory={props.listeningHistory} lastPlayedTrack={props.lastPlayedTrack} />;
            case 'artist':
                const artist = props.artists[view.id];
                return artist ? <ArtistView artist={artist} allPlaylists={props.userPlaylists} addTrackToPlaylist={props.addTrackToPlaylist} /> : <HomeView setView={props.navigate} listeningHistory={props.listeningHistory} lastPlayedTrack={props.lastPlayedTrack} />;
            case 'playlist':
                 const playlist = props.userPlaylists.find(p => p.id === view.id);
                 const playlistTracks = playlist ? playlist.trackIds.map(id => props.tracks.find(t => t.id === id)).filter(Boolean) as Track[] : [];
                 return playlist ? <PlaylistView playlist={playlist} tracks={playlistTracks} allPlaylists={props.userPlaylists} addTrackToPlaylist={props.addTrackToPlaylist} removeTrackFromPlaylist={props.removeTrackFromPlaylist} /> : <HomeView setView={props.navigate} listeningHistory={props.listeningHistory} lastPlayedTrack={props.lastPlayedTrack} />;
            case 'search':
                return <SearchView 
                    tracks={props.tracks} 
                    albums={props.albums} 
                    artists={props.artists} 
                    setView={props.navigate}
                    allPlaylists={props.userPlaylists}
                    addTrackToPlaylist={props.addTrackToPlaylist}
                    createPlaylist={props.createPlaylist}
                    searchHistory={props.searchHistory}
                    addSearchQuery={props.addSearchQuery}
                    removeSearchQuery={props.removeSearchQuery}
                    clearSearchHistory={props.clearSearchHistory}
                    query={props.searchViewQuery}
                    setQuery={props.setSearchViewQuery}
                    aiQuery={props.searchViewAiQuery}
                    setAiQuery={props.setSearchViewAiQuery}
                />;
            case 'library':
                return <LibraryView 
                    userPlaylists={props.userPlaylists}
                    setView={props.navigate}
                    createPlaylist={props.createPlaylist}
                    onFileUpload={props.triggerFileUpload}
                />;
            case 'nowPlaying':
                 return <Player 
                            onGenerateArt={props.handleGenerateArt}
                            isGeneratingArt={props.isGeneratingArt}
                            onAnalyzeLyrics={props.handleAnalyzeLyrics}
                            isAnalyzingLyrics={props.isAnalyzingLyrics}
                            lyricAnalysis={props.lyricAnalysis}
                            onRemoveTag={props.handleRemoveTag}
                        />;
            case 'settings':
                return <SettingsView 
                    visualizerStyle={props.visualizerStyle}
                    setVisualizerStyle={props.setVisualizerStyle}
                    showVisualizer={props.showVisualizer}
                    setShowVisualizer={props.setShowVisualizer}
                />;
            case 'songs':
                 return <AllSongsView 
                    tracks={props.tracks}
                    allPlaylists={props.userPlaylists}
                    addTrackToPlaylist={props.addTrackToPlaylist}
                 />;
            case 'albums':
                return <AlbumsView albums={Object.values(props.albums)} setView={props.navigate} />;
            case 'artists':
                return <ArtistsView artists={Object.values(props.artists)} setView={props.navigate} />;
            case 'recommendations':
                return <RecommendationsView {...view} setView={props.navigate} />;
            default:
                return <HomeView setView={props.navigate} listeningHistory={props.listeningHistory} lastPlayedTrack={props.lastPlayedTrack} />;
        }
    };

    return (
        <div className="bg-gradient-to-br from-[var(--c-bg-start)] to-[var(--c-bg-end)] text-[var(--c-text-primary)] h-screen w-screen overflow-hidden flex flex-col transition-all duration-1000 relative">
            <ParticleBackground />
             {props.showVisualizer && <AudioVisualizer visualizerStyle={props.visualizerStyle} />}
            <input
                type="file"
                accept="audio/*"
                multiple
                onChange={(e) => props.handleFileUpload(e.target.files)}
                ref={props.fileInputRef}
                className="hidden"
            />
            <div className="flex flex-1 overflow-hidden">
                <Sidebar
                    currentView={props.currentView}
                    setView={props.navigate}
                    userPlaylists={props.userPlaylists}
                    createPlaylist={props.createPlaylist}
                    isOpen={props.isMobileSidebarOpen}
                    onClose={() => props.setIsMobileSidebarOpen(false)}
                />
                <main className="flex-1 flex flex-col overflow-y-auto relative lg:pb-0 pb-24 pt-16">
                     <Header 
                        currentView={props.currentView}
                        onMenuClick={() => props.setIsMobileSidebarOpen(true)} 
                        onBack={props.handleBack}
                        canGoBack={props.canGoBack}
                     />
                     <div className="z-10 h-full overflow-y-auto bg-[var(--c-glass-bg)] lg:bg-transparent backdrop-blur-[var(--c-blur)] lg:backdrop-blur-none">
                        {renderView()}
                     </div>
                </main>
            </div>
            <div className="flex-shrink-0 z-20 hidden lg:block">
                <PlayerBar 
                    setView={props.navigate}
                />
            </div>
            
            <AnimatePresence>
                {!props.isMobileNowPlayingOpen && (
                    <MiniPlayer onOpen={() => props.setIsMobileNowPlayingOpen(true)} />
                )}
            </AnimatePresence>
            <NowPlayingMobile 
                isOpen={props.isMobileNowPlayingOpen} 
                onClose={() => props.setIsMobileNowPlayingOpen(false)}
                onGenerateArt={props.handleGenerateArt}
                isGeneratingArt={props.isGeneratingArt}
                onAnalyzeLyrics={props.handleAnalyzeLyrics}
                isAnalyzingLyrics={props.isAnalyzingLyrics}
                lyricAnalysis={props.lyricAnalysis}
                onRemoveTag={props.handleRemoveTag}
            />
        </div>
    );
};

const App: React.FC = () => {
    // Core State
    const [showIntro, setShowIntro] = useState(true);
    const [allTracks, setAllTracks] = useState<Track[]>([]);
    const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
    const [playQueue, setPlayQueue] = useState<Track[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [listeningHistory, addTrackToHistory] = useListeningHistory();
    const [searchHistory, addSearchQuery, removeSearchQuery, clearSearchHistory] = useSearchHistory();

    // Processed Data State
    const [artists, setArtists] = useState<{ [name: string]: Artist }>({});
    const [albums, setAlbums] = useState<{ [name: string]: Album }>({});

    // UI State
    const [currentView, setView] = useState<AppView>({ type: 'home' });
    const [viewHistory, setViewHistory] = useState<AppView[]>([]);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    
    // Search state (lifted for persistence on navigation)
    const [searchViewQuery, setSearchViewQuery] = useState('');
    const [searchViewAiQuery, setSearchViewAiQuery] = useState('');

    // Visualizer and AI state
    const [visualizerStyle, setVisualizerStyle] = useLocalStorage<VisualizerStyle>('visualizerStyle', VisualizerStyle.PLEXUS);
    const [showVisualizer, setShowVisualizer] = useLocalStorage<boolean>('showVisualizer', true);
    const [isGeneratingArt, setIsGeneratingArt] = useState<boolean>(false);
    const [isAnalyzingLyrics, setIsAnalyzingLyrics] = useState<boolean>(false);
    const [lyricAnalysis, setLyricAnalysis] = useState<string | null>(null);
    const [isMobileNowPlayingOpen, setIsMobileNowPlayingOpen] = useState(false);

    // Playlist State
    const [userPlaylists, setUserPlaylists] = useLocalStorage<UserPlaylist[]>("userPlaylists", []);
    
    // Initial load from Telegram cache
    useEffect(() => {
        handleInitialLoad();
    }, []);

    // Process tracks whenever they change
    useEffect(() => {
        const { artists, albums } = processTracks(allTracks);
        setArtists(artists);
        setAlbums(albums);
    }, [allTracks]);

    // Reset lyric analysis when track changes
    useEffect(() => {
      setLyricAnalysis(null);
    }, [currentTrackId]);

    // Navigation logic
    const navigate = (newView: AppView) => {
        const current = currentView;
        if (current.type === newView.type && (!('id' in current) || !('id' in newView) || current.id === newView.id)) {
            setView(newView);
            return;
        }
        setViewHistory(prev => [...prev, current]);
        setView(newView);
    };

    const handleBack = () => {
        if(viewHistory.length > 0) {
            const previousView = viewHistory[viewHistory.length - 1];
            setViewHistory(prev => prev.slice(0, -1));
            setView(previousView);
        }
    };

    // Handlers
    const handlePlayTrack = useCallback((id: string, queue?: Track[]) => {
        setCurrentTrackId(id);
        addTrackToHistory(id);
        setPlayQueue(queue && queue.length > 0 ? queue : allTracks);
    }, [addTrackToHistory, allTracks]);

    const handleIntroCompleted = useCallback(() => setShowIntro(false), []);

    const handleFileUpload = useCallback(async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const newTracks: Track[] = await Promise.all(Array.from(files).map(parseMediaFile));
        setAllTracks(current => [...current, ...newTracks]);
    }, []);

    const triggerFileUpload = () => {
        fileInputRef.current?.click();
    };

    // Lazy lyrics: the list endpoint no longer ships lyrics, so hydrate the
    // currently playing track the first time it is opened.
    const hydratedTrackIds = useRef<Set<string>>(new Set());
    useEffect(() => {
        if (!currentTrackId || hydratedTrackIds.current.has(currentTrackId)) return;
        const track = allTracks.find(t => t.id === currentTrackId);
        if (!track) return;
        hydratedTrackIds.current.add(currentTrackId);
        let cancelled = false;
        (async () => {
            const details = await getTrackDetails(currentTrackId);
            if (cancelled || !details) return;
            setAllTracks(current => current.map(t => (t.id === currentTrackId ? { ...t, ...details } : t)));
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentTrackId]);

    const handleInitialLoad = useCallback(async () => {
        try {
            const tracksFromBackend = await getChannelFiles();
            setAllTracks(tracksFromBackend);
        } catch (error) {
             console.error("Failed to sync with backend on initial load:", error);
        }
    }, []);

    const handleGenerateArt = useCallback(async () => {
        const currentTrack = allTracks.find(t => t.id === currentTrackId);
        if (!currentTrack || currentTrack.picture) return;

        setIsGeneratingArt(true);
        try {
            const prompt = `Create a futuristic, neon, abstract, digital art album cover for a song titled "${currentTrack.title}" by the artist "${currentTrack.artist}". Mood: electronic, vibrant, atmospheric.`;
            const base64Image = await generateImage(prompt);
            setAllTracks(currentTracks => currentTracks.map(t => 
                t.id === currentTrackId ? { ...t, picture: `data:image/jpeg;base64,${base64Image}` } : t
            ));
        } catch (error) {
            console.error("Failed to generate album art:", error);
        } finally {
            setIsGeneratingArt(false);
        }
    }, [currentTrackId, allTracks]);
    
    const handleAnalyzeLyrics = useCallback(async () => {
        const currentTrack = allTracks.find(t => t.id === currentTrackId);
        if (!currentTrack?.lyrics) return;

        setIsAnalyzingLyrics(true);
        setLyricAnalysis(null);
        try {
            const analysis = await analyzeLyrics(currentTrack.lyrics);
            setLyricAnalysis(analysis);
        } catch (error) {
            console.error("Failed to analyze lyrics:", error);
            setLyricAnalysis("Sorry, I couldn't analyze the lyrics at this moment.");
        } finally {
            setIsAnalyzingLyrics(false);
        }
    }, [currentTrackId, allTracks]);

    const handleRemoveTag = useCallback(async (songId: string, tagToRemove: string) => {
        setAllTracks(currentTracks => currentTracks.map(track => {
            if (track.id === songId && track.ai_tags) {
                try {
                    const existingTags: StructuredAiTags = JSON.parse(track.ai_tags);
                    const updatedTags: StructuredAiTags = JSON.parse(JSON.stringify(existingTags));

                    if (updatedTags.genre?.value === tagToRemove) updatedTags.genre = { value: 'N/A', score: 0 };
                    if (updatedTags.subGenre?.value === tagToRemove) updatedTags.subGenre = undefined;
                    if (updatedTags.vocalStyle?.value === tagToRemove) updatedTags.vocalStyle = undefined;
                    if (updatedTags.era?.value === tagToRemove) updatedTags.era = undefined;

                    if (updatedTags.moods) {
                        updatedTags.moods = updatedTags.moods.filter(t => t.value !== tagToRemove);
                    }
                    if (updatedTags.instruments) {
                        updatedTags.instruments = updatedTags.instruments.filter(t => t.value !== tagToRemove);
                    }
                    
                    return { ...track, ai_tags: JSON.stringify(updatedTags) };
                } catch {
                    return track;
                }
            }
            return track;
        }));

        try {
            await removeAiTag(songId, tagToRemove);
        } catch (error) {
            console.error(`Failed to remove tag for song ${songId}:`, error);
            handleInitialLoad();
        }
    }, [handleInitialLoad]);

    const createPlaylist = useCallback((name: string, trackIds: string[] = []) => {
        const newPlaylist: UserPlaylist = {
            id: Date.now().toString(),
            name: name || `My Playlist #${userPlaylists.length + 1}`,
            trackIds: trackIds
        };
        setUserPlaylists(current => [...current, newPlaylist]);
        navigate({ type: 'playlist', id: newPlaylist.id });
    }, [userPlaylists, setUserPlaylists, navigate]);

    const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
        setUserPlaylists(current => current.map(p => 
            p.id === playlistId ? { ...p, trackIds: p.trackIds.filter(id => id !== trackId) } : p
        ));
    }, [setUserPlaylists]);

    const addTrackToPlaylist = useCallback((playlistId: string, trackId: string) => {
        setUserPlaylists(current => current.map(p => 
            (p.id === playlistId && !p.trackIds.includes(trackId)) ? { ...p, trackIds: [...p.trackIds, trackId] } : p
        ));
    }, [setUserPlaylists]);
    
    const currentTrack = allTracks.find(t => t.id === currentTrackId) || null;
    const currentQueue = playQueue.length > 0 ? playQueue : allTracks;
    const currentTrackIndexInQueue = currentQueue.findIndex(t => t.id === currentTrackId);
    
    const handleNextPrev = (direction: 'next' | 'prev') => {
        if (currentQueue.length === 0) return;
        if (currentTrackIndexInQueue === -1 && currentQueue.length > 0) {
            handlePlayTrack(currentQueue[0].id, currentQueue);
            return;
        }
        const offset = direction === 'next' ? 1 : -1;
        const newIndex = (currentTrackIndexInQueue + offset + currentQueue.length) % currentQueue.length;
        handlePlayTrack(currentQueue[newIndex].id, currentQueue);
    };

    const lastPlayedTrack = useMemo(() => {
        return listeningHistory.length > 0 ? allTracks.find(t => t.id === listeningHistory[0]) || null : null;
    }, [listeningHistory, allTracks]);

    return (
        <PlayerContextProvider
            track={currentTrack}
            onNext={() => handleNextPrev('next')}
            onPrev={() => handleNextPrev('prev')}
            setCurrentTrackById={handlePlayTrack}
        >
            <ThemeContextProvider>
                <AnimatePresence mode="wait">
                    {showIntro ? (
                        <Intro key="intro" onCompleted={handleIntroCompleted} />
                    ) : (
                         <motion.div
                            key="main-app"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.8, ease: "easeInOut" }}
                            className="h-full w-full fixed inset-0"
                         >
                            <AppUI
                                currentView={currentView}
                                navigate={navigate}
                                handleBack={handleBack}
                                canGoBack={viewHistory.length > 0}
                                tracks={allTracks}
                                artists={artists}
                                albums={albums}
                                userPlaylists={userPlaylists}
                                fileInputRef={fileInputRef}
                                handleFileUpload={handleFileUpload}
                                triggerFileUpload={triggerFileUpload}
                                createPlaylist={createPlaylist}
                                deletePlaylist={(id) => {}}
                                addTrackToPlaylist={addTrackToPlaylist}
                                removeTrackFromPlaylist={removeTrackFromPlaylist}
                                visualizerStyle={visualizerStyle}
                                setVisualizerStyle={setVisualizerStyle}
                                showVisualizer={showVisualizer}
                                setShowVisualizer={setShowVisualizer}
                                handleGenerateArt={handleGenerateArt}
                                isGeneratingArt={isGeneratingArt}
                                handleAnalyzeLyrics={handleAnalyzeLyrics}
                                isAnalyzingLyrics={isAnalyzingLyrics}
                                lyricAnalysis={lyricAnalysis}
                                isMobileNowPlayingOpen={isMobileNowPlayingOpen}
                                setIsMobileNowPlayingOpen={setIsMobileNowPlayingOpen}
                                isMobileSidebarOpen={isMobileSidebarOpen}
                                setIsMobileSidebarOpen={setIsMobileSidebarOpen}
                                listeningHistory={listeningHistory}
                                lastPlayedTrack={lastPlayedTrack}
                                searchHistory={searchHistory}
                                addSearchQuery={addSearchQuery}
                                removeSearchQuery={removeSearchQuery}
                                clearSearchHistory={clearSearchHistory}
                                searchViewQuery={searchViewQuery}
                                setSearchViewQuery={setSearchViewQuery}
                                searchViewAiQuery={searchViewAiQuery}
                                setSearchViewAiQuery={setSearchViewAiQuery}
                                handleRemoveTag={handleRemoveTag}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>
            </ThemeContextProvider>
        </PlayerContextProvider>
    );
};

export default App;
