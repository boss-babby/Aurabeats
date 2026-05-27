import React from 'react';
import { motion } from 'framer-motion';
import { Track } from '../types';
import { Music, Play, Pause } from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';

interface TrackCardProps {
    track: Track;
}

export const TrackCard: React.FC<TrackCardProps> = ({ track }) => {
    const { currentTrack, isPlaying, setCurrentTrackById, play, pause } = usePlayer();
    const isActive = currentTrack?.id === track.id;
    const isTrackPlaying = isActive && isPlaying;

    const handlePlay = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isActive) {
            isTrackPlaying ? pause() : play();
        } else {
            setCurrentTrackById(track.id);
        }
    };
    
    return (
        <motion.div
            onClick={() => setCurrentTrackById(track.id)}
            className="bg-white/5 p-4 rounded-lg hover:bg-white/10 transition-colors cursor-pointer group relative"
            whileHover={{ scale: 1.03 }}
        >
            <div className="aspect-square rounded-md overflow-hidden mb-4 shadow-lg bg-black/20 relative">
                 {track.picture ? (
                    <img src={track.picture} alt={track.title} className="w-full h-full object-cover"/>
                ) : (
                    <div className="w-full h-full flex items-center justify-center">
                        <Music size={48} className="text-[var(--c-text-secondary)]"/>
                    </div>
                )}
                <button 
                    onClick={handlePlay} 
                    className={`absolute right-2 bottom-2 bg-[var(--c-primary)] text-white w-12 h-12 rounded-full flex items-center justify-center
                               shadow-lg transition-all transform scale-0 group-hover:scale-100 opacity-0 group-hover:opacity-100
                               ${isActive ? 'scale-100 opacity-100' : ''}`}
                    style={{boxShadow: 'var(--c-primary-glow)'}}
                >
                    {isTrackPlaying ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
                </button>
            </div>
            <p className="font-bold truncate">{track.title}</p>
            <p className="text-sm text-[var(--c-text-secondary)] truncate">{track.artist}</p>
        </motion.div>
    );
};
