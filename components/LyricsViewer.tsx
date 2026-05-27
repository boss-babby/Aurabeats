import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { Loader2, Music, Wand2 } from 'lucide-react';
import { motion } from 'framer-motion';

interface LyricsViewerProps {
    onAnalyzeLyrics: () => void;
    isAnalyzingLyrics: boolean;
    analysisResult: string | null;
}

export const LyricsViewer: React.FC<LyricsViewerProps> = ({ onAnalyzeLyrics, isAnalyzingLyrics, analysisResult }) => {
    const { currentTrack } = usePlayer();
    const lyricsContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (lyricsContainerRef.current) {
            lyricsContainerRef.current.scrollTop = 0;
        }
    }, [currentTrack]);
    
    return (
        <div className="flex flex-col h-full">
            <h2 className="text-xl font-bold text-[var(--c-text-primary)] mb-4 flex-shrink-0" style={{ textShadow: 'var(--c-primary-glow)' }}>Lyrics</h2>
            <div ref={lyricsContainerRef} className="flex-1 overflow-y-auto pr-2">
                {currentTrack?.lyrics ? (
                    <p className="whitespace-pre-wrap text-[var(--c-text-secondary)] text-lg leading-loose">
                        {currentTrack.lyrics}
                    </p>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-[var(--c-text-secondary)]">
                        <Music size={48} className="mb-4" />
                        <p>No lyrics found for this track.</p>
                    </div>
                )}
            </div>
            {currentTrack?.lyrics && (
                <div className="flex-shrink-0 pt-4 mt-4 border-t border-[var(--c-glass-border)]">
                    <motion.button
                        onClick={onAnalyzeLyrics}
                        disabled={isAnalyzingLyrics}
                        className="w-full bg-[var(--c-primary)] text-[var(--c-text-on-primary)] font-bold py-2.5 px-4 rounded-full flex items-center justify-center gap-2 disabled:opacity-50"
                        style={{ boxShadow: 'var(--c-primary-glow)'}}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        {isAnalyzingLyrics ? <Loader2 className="animate-spin" /> : <Wand2 />}
                        {isAnalyzingLyrics ? 'Analyzing...' : 'Analyze with AI'}
                    </motion.button>
                    {analysisResult && (
                         <div className="mt-4 p-4 bg-black/20 rounded-lg">
                            <h3 className="font-semibold text-[var(--c-primary)] mb-2">AI Analysis:</h3>
                            <p className="text-sm text-[var(--c-text-secondary)]">{analysisResult}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};