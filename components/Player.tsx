import React, { useState } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { LyricsViewer } from './LyricsViewer';
import { ImageIcon, Loader2, Wand2, Music } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { TagManager } from './TagManager';
import { Track } from '../types';

interface PlayerProps {
    onGenerateArt: () => void;
    isGeneratingArt: boolean;
    onAnalyzeLyrics: () => void;
    isAnalyzingLyrics: boolean;
    lyricAnalysis: string | null;
    onRemoveTag: (songId: string, tag: string) => void;
}

type PlayerTab = 'lyrics' | 'tags';

export const Player: React.FC<PlayerProps> = ({ 
    onGenerateArt, isGeneratingArt, 
    onAnalyzeLyrics, isAnalyzingLyrics, lyricAnalysis,
    onRemoveTag
}) => {
    const { currentTrack } = usePlayer();
    const [activeTab, setActiveTab] = useState<PlayerTab>('lyrics');

    if (!currentTrack) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-[var(--c-text-secondary)]">
                <Music size={48} className="mr-4"/>
                <p className="mt-4 text-lg">Your AuraBeat Player</p>
                <p>Select a song from your library to begin.</p>
            </div>
        );
    }

    const TabContent = () => {
        switch (activeTab) {
            case 'lyrics':
                return (
                    <LyricsViewer 
                        onAnalyzeLyrics={onAnalyzeLyrics}
                        isAnalyzingLyrics={isAnalyzingLyrics}
                        analysisResult={lyricAnalysis}
                    />
                );
            case 'tags':
                return <TagManager track={currentTrack} onRemoveTag={onRemoveTag} />;
            default:
                return null;
        }
    }

    return (
        <div className="grid grid-cols-5 grid-rows-1 h-full w-full p-4 md:p-6 gap-6 overflow-hidden">
            
            {/* Center: Now Playing Card */}
            <motion.div 
                key={currentTrack.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="col-span-3 flex flex-col items-center justify-center h-full"
            >
                <motion.div 
                    className="relative w-full max-w-md aspect-square rounded-2xl overflow-hidden group"
                    style={{
                        boxShadow: '0 20px 50px rgba(0,0,0,0.5), var(--c-primary-glow)'
                    }}
                    layoutId={`player-art-${currentTrack.id}`}
                >
                    {currentTrack.picture ? (
                         <img src={currentTrack.picture} alt={currentTrack.title} className="w-full h-full object-cover"/>
                    ) : (
                        <div className="w-full h-full bg-[var(--c-glass-bg)] backdrop-blur-sm flex flex-col items-center justify-center text-[var(--c-text-secondary)]">
                            <ImageIcon size={64} className="mb-4 text-[var(--c-text-primary)]" style={{ filter: 'drop-shadow(var(--c-primary-glow))' }}/>
                            <p className="text-[var(--c-text-primary)]">No Album Art</p>
                            <motion.button
                                onClick={onGenerateArt}
                                disabled={isGeneratingArt}
                                className="mt-4 bg-[var(--c-primary)] text-[var(--c-text-on-primary)] px-4 py-2 rounded-full flex items-center gap-2 transition-all disabled:opacity-50"
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                style={{ boxShadow: 'var(--c-primary-glow)'}}
                            >
                                {isGeneratingArt ? <Loader2 className="animate-spin" /> : <Wand2 />}
                                {isGeneratingArt ? 'Generating...' : 'Generate with AI'}
                            </motion.button>
                        </div>
                    )}
                    {isGeneratingArt && !currentTrack.picture && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <Loader2 size={48} className="text-white animate-spin"/>
                        </div>
                    )}
                </motion.div>

                 <div className="text-center mt-6">
                    <h2 className="text-4xl font-bold text-[var(--c-text-primary)]" style={{ textShadow: 'var(--c-primary-glow)' }}>{currentTrack.title}</h2>
                    <p className="text-2xl text-[var(--c-text-secondary)]">{currentTrack.artist}</p>
                </div>
            </motion.div>

            {/* Right Side: Tabbed View */}
            <div className="col-span-2 relative flex flex-col h-full bg-[var(--c-glass-bg)] backdrop-blur-[var(--c-blur)] border border-[var(--c-glass-border)] rounded-2xl p-4 md:p-6 overflow-hidden">
                <div className="flex-shrink-0 mb-4 border-b border-[var(--c-glass-border)]">
                    <div className="flex gap-4">
                         <button 
                            onClick={() => setActiveTab('lyrics')}
                            className={`py-2 px-1 relative font-semibold ${activeTab === 'lyrics' ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]'}`}
                        >
                            Lyrics
                            {activeTab === 'lyrics' && <motion.div layoutId="player-tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--c-primary)]" />}
                        </button>
                         <button 
                            onClick={() => setActiveTab('tags')}
                            className={`py-2 px-1 relative font-semibold ${activeTab === 'tags' ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]'}`}
                        >
                            AI Tags
                            {activeTab === 'tags' && <motion.div layoutId="player-tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--c-primary)]" />}
                        </button>
                    </div>
                </div>
                <div className="flex-1 overflow-hidden">
                     <AnimatePresence mode="wait">
                        <motion.div
                            key={activeTab}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            className="h-full"
                        >
                            <TabContent />
                        </motion.div>
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};