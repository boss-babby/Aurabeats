import React from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { Play, Pause, SkipBack, SkipForward, Shuffle, Repeat } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const buttonVariants = {
    tap: { scale: 0.9, filter: 'brightness(0.8)' },
    hover: { scale: 1.1, filter: 'brightness(1.2)' },
};

export const PlayerControls: React.FC = () => {
    const { isPlaying, play, pause, isLooping, toggleLoop, next, prev } = usePlayer();
    const [isShuffling, setIsShuffling] = React.useState(false);
    
    return (
        <div className="flex items-center justify-center gap-4 md:gap-6">
            <motion.button 
                variants={buttonVariants}
                whileTap="tap"
                whileHover="hover"
                onClick={() => setIsShuffling(!isShuffling)} 
                className={`p-2 rounded-full transition-colors ${isShuffling ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]'}`}
                style={{ filter: isShuffling ? 'drop-shadow(var(--c-primary-glow))' : 'none' }}
                title="Shuffle"
            >
                <Shuffle size={20} />
            </motion.button>
            <motion.button 
                variants={buttonVariants}
                whileTap="tap"
                whileHover="hover"
                onClick={prev} 
                className="p-2 rounded-full text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)] transition-colors"
                title="Previous"
            >
                <SkipBack size={24} />
            </motion.button>
            <motion.button
                onClick={isPlaying ? pause : play}
                className="bg-[var(--c-primary)] text-[var(--c-text-on-primary)] rounded-full p-4 flex items-center justify-center"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                title={isPlaying ? 'Pause' : 'Play'}
                style={{
                    width: 64, 
                    height: 64,
                    boxShadow: 'var(--c-primary-glow)'
                }}
            >
                 <AnimatePresence mode="wait">
                    <motion.div
                        key={isPlaying ? 'pause' : 'play'}
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.5 }}
                        className="flex items-center justify-center"
                    >
                        {isPlaying ? <Pause size={32} className="fill-current"/> : <Play size={32} className="fill-current ml-1" />}
                    </motion.div>
                </AnimatePresence>
            </motion.button>
            <motion.button 
                variants={buttonVariants}
                whileTap="tap"
                whileHover="hover"
                onClick={next} 
                className="p-2 rounded-full text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)] transition-colors"
                title="Next"
            >
                <SkipForward size={24} />
            </motion.button>
            <motion.button 
                variants={buttonVariants}
                whileTap="tap"
                whileHover="hover"
                onClick={toggleLoop} 
                className={`p-2 rounded-full transition-colors ${isLooping ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]'}`}
                 style={{ filter: isLooping ? 'drop-shadow(var(--c-primary-glow))' : 'none' }}
                title="Repeat"
            >
                <Repeat size={20} />
            </motion.button>
        </div>
    );
};