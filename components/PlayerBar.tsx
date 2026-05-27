import React from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { PlayerControls } from './PlayerControls';
import { ProgressBar } from './ProgressBar';
import { VolumeControl } from './VolumeControl';
import { Music } from 'lucide-react';
import { AppView } from '../types';

interface PlayerBarProps {
    setView: (view: AppView) => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({ setView }) => {
    const { currentTrack } = usePlayer();

    return (
        <div className="h-24 bg-black/50 backdrop-blur-lg border-t border-white/10 p-4 flex items-center justify-between gap-6">
            <div className="w-1/4 flex items-center gap-4 min-w-0">
                {currentTrack ? (
                    <>
                        <button onClick={() => setView({ type: 'nowPlaying' })} className="flex-shrink-0 w-14 h-14 rounded-md bg-black/20 overflow-hidden hover:scale-105 transition-transform">
                            {currentTrack.picture ? (
                                <img src={currentTrack.picture} alt={currentTrack.title} className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                    <Music size={24} className="text-[var(--c-text-secondary)]" />
                                </div>
                            )}
                        </button>
                        <div className="overflow-hidden">
                            <button onClick={() => setView({ type: 'nowPlaying' })} className="font-semibold truncate text-white text-left hover:underline">{currentTrack.title}</button>
                            <p className="text-sm text-[var(--c-text-secondary)] truncate">{currentTrack.artist}</p>
                        </div>
                    </>
                ) : (
                    <div className="w-full h-14"></div>
                )}
            </div>
            
            <div className="w-1/2 flex flex-col items-center gap-2">
                <PlayerControls />
                <ProgressBar />
            </div>

            <div className="w-1/4 flex justify-end items-center">
                <VolumeControl />
            </div>
        </div>
    );
};