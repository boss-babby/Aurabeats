import React, { useEffect, useRef, useMemo } from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { Loader2, Music, Wand2 } from 'lucide-react';
import { motion } from 'framer-motion';

interface LyricsViewerProps {
    onAnalyzeLyrics: () => void;
    isAnalyzingLyrics: boolean;
    analysisResult: string | null;
}

interface SyncedLine {
    time: number; // In seconds
    text: string;
}

// Robust LRC Format Timestamp Parser
const parseLRC = (lrcText: string): SyncedLine[] => {
    const lines = lrcText.split('\n');
    const parsedLines: SyncedLine[] = [];
    const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;

    for (const line of lines) {
        const match = timeRegex.exec(line);
        if (match) {
            const minutes = parseInt(match[1], 10);
            const seconds = parseInt(match[2], 10);
            const milliseconds = parseInt(match[3], 10);
            
            // Handle centisecond .xx (x10 factor) vs millisecond .xxx formats
            const msFactor = match[3].length === 2 ? 10 : 1;
            const timeInSeconds = minutes * 60 + seconds + (milliseconds * msFactor) / 1000;
            
            const text = line.replace(timeRegex, '').trim();
            parsedLines.push({ time: timeInSeconds, text });
        }
    }
    
    return parsedLines.sort((a, b) => a.time - b.time);
};

export const LyricsViewer: React.FC<LyricsViewerProps> = ({ onAnalyzeLyrics, isAnalyzingLyrics, analysisResult }) => {
    const { currentTrack, currentTime, seek } = usePlayer();
    const lyricsContainerRef = useRef<HTMLDivElement>(null);

    // Check if the lyrics string contains synchronized timestamps
    const isSynced = useMemo(() => {
        if (!currentTrack?.lyrics) return false;
        return currentTrack.lyrics.includes('[') && /\[\d{2}:\d{2}\.\d{2,3}\]/.test(currentTrack.lyrics);
    }, [currentTrack?.lyrics]);

    // Parse timestamp arrays
    const parsedLyrics = useMemo(() => {
        if (!currentTrack?.lyrics || !isSynced) return [];
        return parseLRC(currentTrack.lyrics);
    }, [currentTrack?.lyrics, isSynced]);

    // Compute which line should be active in real-time
    const activeIndex = useMemo(() => {
        if (parsedLyrics.length === 0) return -1;
        
        let index = -1;
        for (let i = 0; i < parsedLyrics.length; i++) {
            if (currentTime >= parsedLyrics[i].time) {
                index = i;
            } else {
                break;
            }
        }
        return index;
    }, [parsedLyrics, currentTime]);

    // Centered Smooth Scrolling Effect
    useEffect(() => {
        if (isSynced && activeIndex !== -1) {
            const activeEl = document.getElementById(`lyric-line-${activeIndex}`);
            if (activeEl && lyricsContainerRef.current) {
                activeEl.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center'
                });
            }
        }
    }, [activeIndex, isSynced]);

    // Reset scroll on track change
    useEffect(() => {
        if (lyricsContainerRef.current) {
            lyricsContainerRef.current.scrollTop = 0;
        }
    }, [currentTrack]);

    const handleLineClick = (time: number) => {
        seek(time);
    };

    return (
        <div className="flex flex-col h-full select-none">
            <h2 className="text-xl font-bold text-[var(--c-text-primary)] mb-4 flex-shrink-0" style={{ textShadow: 'var(--c-primary-glow)' }}>
                Lyrics
            </h2>
            
            <div 
                ref={lyricsContainerRef} 
                className="flex-1 overflow-y-auto pr-2 scrollbar-none mask-image-y"
                style={{
                    maskImage: 'linear-gradient(to bottom, transparent, white 20%, white 80%, transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, transparent, white 20%, white 80%, transparent)'
                }}
            >
                {currentTrack?.lyrics ? (
                    isSynced ? (
                        /* Synced Apple Music-style scrolling lyrics */
                        <div className="py-[40%] space-y-6 flex flex-col items-center text-center">
                            {parsedLyrics.map((line, idx) => {
                                const isActive = idx === activeIndex;
                                return (
                                    <motion.p
                                        key={idx}
                                        id={`lyric-line-${idx}`}
                                        onClick={() => handleLineClick(line.time)}
                                        className={`px-4 py-1 text-xl font-bold transition-all duration-300 cursor-pointer w-full leading-relaxed select-none ${
                                            isActive
                                                ? 'text-white scale-105 opacity-100 font-extrabold filter drop-shadow-[0_0_8px_var(--c-primary)]'
                                                : 'text-[var(--c-text-secondary)] opacity-40 hover:opacity-80'
                                        }`}
                                        animate={{
                                            scale: isActive ? 1.06 : 0.98,
                                            y: isActive ? 0 : 2
                                        }}
                                        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                                    >
                                        {line.text || '•••'}
                                    </motion.p>
                                );
                            })}
                        </div>
                    ) : (
                        /* Static plain-text lyrics fallback */
                        <p className="whitespace-pre-wrap text-[var(--c-text-secondary)] text-lg leading-loose font-medium py-4 px-2">
                            {currentTrack.lyrics}
                        </p>
                    )
                ) : (
                    /* Empty state */
                    <div className="flex flex-col items-center justify-center h-full text-[var(--c-text-secondary)]">
                        <Music size={48} className="mb-4 text-white/20 animate-pulse" />
                        <p className="font-semibold">No lyrics loaded for this track.</p>
                    </div>
                )}
            </div>

            {currentTrack?.lyrics && (
                <div className="flex-shrink-0 pt-4 mt-4 border-t border-[var(--c-glass-border)] z-10 bg-transparent">
                    <motion.button
                        onClick={onAnalyzeLyrics}
                        disabled={isAnalyzingLyrics}
                        className="w-full bg-[var(--c-primary)] text-[var(--c-text-on-primary)] font-bold py-2.5 px-4 rounded-full flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-md"
                        style={{ boxShadow: 'var(--c-primary-glow)'}}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                    >
                        {isAnalyzingLyrics ? <Loader2 className="animate-spin" size={18} /> : <Wand2 size={18} />}
                        {isAnalyzingLyrics ? 'Analyzing Meaning...' : 'Explain with Gemini AI'}
                    </motion.button>
                    {analysisResult && (
                         <div className="mt-4 p-4 bg-black/30 rounded-xl border border-[var(--c-glass-border)] max-h-40 overflow-y-auto">
                            <h3 className="font-semibold text-[var(--c-primary)] mb-2 text-sm flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--c-primary)] animate-ping" />
                                AI Insight:
                            </h3>
                            <p className="text-xs text-[var(--c-text-secondary)] leading-relaxed">{analysisResult}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
