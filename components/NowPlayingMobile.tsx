import React, { useState } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { PlayerControls } from './PlayerControls';
import { ProgressBar } from './ProgressBar';
import { VolumeControl } from './VolumeControl';
import { LyricsViewer } from './LyricsViewer';
import { ChevronDown, ImageIcon, Loader2, Wand2, Tags, Music2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { TagManager } from './TagManager';
import { Track } from '../types';

interface NowPlayingMobileProps {
    isOpen: boolean;
    onClose: () => void;
    onGenerateArt: () => void;
    isGeneratingArt: boolean;
    onAnalyzeLyrics: () => void;
    isAnalyzingLyrics: boolean;
    lyricAnalysis: string | null;
    onRemoveTag: (songId: string, tag: string) => void;
}

type MobilePlayerTab = 'player' | 'lyrics' | 'tags';

export const NowPlayingMobile: React.FC<NowPlayingMobileProps> = ({ 
    isOpen, onClose,
    onGenerateArt, isGeneratingArt, 
    onAnalyzeLyrics, isAnalyzingLyrics, lyricAnalysis,
    onRemoveTag
}) => {
    const { currentTrack } = usePlayer();
    const [activeTab, setActiveTab] = useState<MobilePlayerTab>('player');

    if (!currentTrack) return null;

    const mainContent = (
        <div className="flex-1 flex flex-col items-center justify-center p-4 relative overflow-hidden">
            <motion.div 
                className="relative w-full max-w-[70vw] aspect-square rounded-full overflow-hidden group mt-8 z-10"
                style={{ boxShadow: 'var(--c-primary-glow)' }}
                animate={{ scale: [1, 1.03, 1]}}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            >
                {currentTrack.picture ? (
                     <img src={currentTrack.picture} alt={currentTrack.title} className="w-full h-full object-cover"/>
                ) : (
                     <div className="w-full h-full bg-[var(--c-glass-bg)] backdrop-blur-sm flex flex-col items-center justify-center text-[var(--c-text-secondary)] p-2 text-center">
                        <ImageIcon size={48} className="mb-2 text-[var(--c-text-primary)]" style={{ filter: 'drop-shadow(var(--c-primary-glow))' }}/>
                        <p className="text-sm text-[var(--c-text-primary)]">No Art</p>
                        <motion.button
                            onClick={onGenerateArt}
                            disabled={isGeneratingArt}
                            className="mt-2 bg-[var(--c-primary)] text-[var(--c-text-on-primary)] px-3 py-1 text-xs rounded-full flex items-center gap-1 transition-all disabled:bg-opacity-50"
                            style={{ boxShadow: 'var(--c-primary-glow)' }}
                        >
                            {isGeneratingArt ? <Loader2 className="animate-spin" /> : <Wand2 size={12}/>}
                            {isGeneratingArt ? '...' : 'AI Art'}
                        </motion.button>
                    </div>
                )}
            </motion.div>
            <div className="text-center mt-6 z-10">
                <h2 className="text-2xl font-bold text-[var(--c-text-primary)]" style={{ textShadow: 'var(--c-primary-glow)' }}>{currentTrack.title}</h2>
                <p className="text-lg text-[var(--c-text-secondary)]">{currentTrack.artist}</p>
            </div>
            <div className="flex-grow"></div>
            <div className="w-full">
                <ProgressBar />
                <div className="mt-4">
                    <PlayerControls />
                </div>
                <div className="mt-6 flex justify-center">
                    <VolumeControl />
                </div>
            </div>
        </div>
    );
    
    const lyricsContent = (
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
            <LyricsViewer 
                onAnalyzeLyrics={onAnalyzeLyrics}
                isAnalyzingLyrics={isAnalyzingLyrics}
                analysisResult={lyricAnalysis}
            />
        </div>
    );

    const tagsContent = (
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
            <TagManager track={currentTrack} onRemoveTag={onRemoveTag} />
        </div>
    );


    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div 
                    className="fixed inset-0 bg-gradient-to-br from-[var(--c-bg-start)] to-[var(--c-bg-end)] z-50 flex flex-col"
                    initial={{ y: '100%' }}
                    animate={{ y: '0%' }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', damping: 30, stiffness: 250 }}
                >
                    <div className="flex-shrink-0 p-4 flex justify-between items-center z-20">
                        <button onClick={onClose} className="p-2">
                            <ChevronDown size={28} />
                        </button>
                        <div className="flex gap-1 bg-[var(--c-glass-bg)] backdrop-blur-sm border border-[var(--c-glass-border)] p-1 rounded-full">
                            <button
                                onClick={() => setActiveTab('player')}
                                className={`px-4 py-1.5 rounded-full text-sm transition-colors ${activeTab === 'player' ? 'bg-[var(--c-primary)] text-[var(--c-text-on-primary)]' : 'bg-transparent text-[var(--c-text-secondary)]'}`}
                            >
                                Player
                            </button>
                             <button
                                onClick={() => setActiveTab('lyrics')}
                                className={`px-4 py-1.5 rounded-full text-sm transition-colors ${activeTab === 'lyrics' ? 'bg-[var(--c-primary)] text-[var(--c-text-on-primary)]' : 'bg-transparent text-[var(--c-text-secondary)]'}`}
                            >
                                Lyrics
                            </button>
                            <button
                                onClick={() => setActiveTab('tags')}
                                className={`px-4 py-1.5 rounded-full text-sm transition-colors ${activeTab === 'tags' ? 'bg-[var(--c-primary)] text-[var(--c-text-on-primary)]' : 'bg-transparent text-[var(--c-text-secondary)]'}`}
                            >
                                Tags
                            </button>
                        </div>
                        <div className="w-10"></div>
                    </div>
                    
                    <div className="flex-1 flex flex-col overflow-hidden z-10">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeTab}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="h-full flex flex-col"
                            >
                                {activeTab === 'player' && mainContent}
                                {activeTab === 'lyrics' && lyricsContent}
                                {activeTab === 'tags' && tagsContent}
                            </motion.div>
                        </AnimatePresence>
                    </div>

                </motion.div>
            )}
        </AnimatePresence>
    );
};