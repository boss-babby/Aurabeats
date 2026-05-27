
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePlayer } from '../contexts/PlayerContext';
import { Play, Pause, Music } from 'lucide-react';

interface MiniPlayerProps {
    onOpen: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ onOpen }) => {
    const { currentTrack, isPlaying, play, pause, currentTime, duration } = usePlayer();

    if (!currentTrack) return null;

    const handlePlayPause = (e: React.MouseEvent) => {
        e.stopPropagation();
        isPlaying ? pause() : play();
    };
    
    const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

    return (
        <motion.div
            className="fixed bottom-0 left-0 right-0 z-40 lg:hidden"
            initial={{ y: "100%" }}
            animate={{ y: "0%" }}
            exit={{ y: "100%" }}
            transition={{ type: 'spring', stiffness: 400, damping: 40 }}
        >
            <div className="bg-[var(--c-glass-bg)] backdrop-blur-[var(--c-blur)] border-t border-[var(--c-glass-border)] p-2 m-2 rounded-xl cursor-pointer" onClick={onOpen}>
                <div className="absolute top-0 left-0 w-full h-0.5 bg-white/10">
                    <div 
                        className="h-full bg-[var(--c-primary)]"
                        style={{ width: `${progress}%`, boxShadow: 'var(--c-primary-glow)' }}
                    />
                </div>
                
                <div className="flex items-center gap-4">
                    <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-black/20 overflow-hidden">
                        {currentTrack.picture ? (
                            <img src={currentTrack.picture} alt={currentTrack.title} className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center">
                                <Music size={24} className="text-[var(--c-text-secondary)]" />
                            </div>
                        )}
                    </div>
                    <div className="flex-1 overflow-hidden">
                        <p className="font-semibold truncate text-[var(--c-text-primary)]">{currentTrack.title}</p>
                        <p className="text-sm text-[var(--c-text-secondary)] truncate">{currentTrack.artist}</p>
                    </div>
                    <motion.button
                        onClick={handlePlayPause}
                        className="flex-shrink-0 w-12 h-12 flex items-center justify-center rounded-full text-[var(--c-text-primary)]"
                        whileTap={{ scale: 0.9 }}
                    >
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={isPlaying ? 'pause' : 'play'}
                                initial={{ opacity: 0, scale: 0.5 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.5 }}
                            >
                                {isPlaying ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
                            </motion.div>
                        </AnimatePresence>
                    </motion.button>
                </div>
            </div>
        </motion.div>
    );
};
