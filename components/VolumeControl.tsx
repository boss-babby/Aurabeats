import React from 'react';
import { usePlayer } from '../contexts/PlayerContext';
import { Volume2, Volume1, VolumeX } from 'lucide-react';

export const VolumeControl: React.FC = () => {
    const { volume, setVolume } = usePlayer();

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setVolume(Number(e.target.value));
    };
    
    const getVolumeIcon = () => {
        if (volume === 0) return <VolumeX size={24} />;
        if (volume < 0.5) return <Volume1 size={24} />;
        return <Volume2 size={24} />;
    };

    return (
        <div className="flex items-center gap-3 w-full max-w-[150px]">
            <div className="text-[var(--c-text-secondary)] hover:text-[var(--c-primary)] cursor-pointer transition-colors" onClick={() => setVolume(volume > 0 ? 0 : 1)}>
                {getVolumeIcon()}
            </div>
            <div className="relative w-full h-4 flex items-center group">
                 <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={volume}
                    onChange={handleVolumeChange}
                    className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 
                               [&::-webkit-slider-runnable-track]:h-1
                               group-hover:[&::-webkit-slider-runnable-track]:h-2
                               [&::-webkit-slider-runnable-track]:rounded-full
                               [&::-webkit-slider-runnable-track]:bg-transparent
                               [&::-webkit-slider-thumb]:appearance-none
                               [&::-webkit-slider-thumb]:h-3
                               [&::-webkit-slider-thumb]:w-3
                               [&::-webkit-slider-thumb]:rounded-full
                               [&::-webkit-slider-thumb]:bg-[var(--c-primary)]
                               [&::-webkit-slider-thumb]:opacity-0
                               group-hover:[&::-webkit-slider-thumb]:opacity-100
                               transition-opacity"
                               style={{
                                   filter: `drop-shadow(var(--c-primary-glow))`
                               }}
                />
                <div className="absolute top-1/2 -translate-y-1/2 left-0 w-full h-1 group-hover:h-2 bg-white/10 rounded-full transition-all">
                    <div
                        className="h-full bg-[var(--c-primary)] rounded-full"
                        style={{ 
                            width: `${volume * 100}%`,
                            boxShadow: 'var(--c-primary-glow)' 
                        }}
                    ></div>
                </div>
            </div>
        </div>
    );
};