import React from 'react';
import { usePlayer } from '../contexts/PlayerContext';

const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00';
    const floorSeconds = Math.floor(seconds);
    const min = Math.floor(floorSeconds / 60);
    const sec = floorSeconds % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
};

export const ProgressBar: React.FC = () => {
    const { currentTime, duration, seek } = usePlayer();

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        seek(Number(e.target.value));
    };
    
    const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
    const gradientStyle = {
        background: `linear-gradient(to right, var(--c-primary), var(--c-primary) ${progress}%, transparent ${progress}%)`
    };

    return (
        <div className="flex items-center gap-4 w-full px-4 lg:px-0">
            <span className="text-sm text-[var(--c-text-secondary)] w-12 text-right">{formatTime(currentTime)}</span>
            <div className="relative w-full h-4 flex items-center group">
                <input
                    type="range"
                    min="0"
                    max={duration || 0}
                    value={currentTime}
                    onChange={handleSeek}
                    className="absolute w-full h-full appearance-none bg-transparent cursor-pointer z-10 
                               [&::-webkit-slider-runnable-track]:h-1
                               group-hover:[&::-webkit-slider-runnable-track]:h-2
                               [&::-webkit-slider-runnable-track]:rounded-full
                               [&::-webkit-slider-runnable-track]:bg-transparent
                               [&::-webkit-slider-thumb]:appearance-none
                               [&::-webkit-slider-thumb]:h-4
                               [&::-webkit-slider-thumb]:w-4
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
                        className="h-full bg-[var(--c-primary)] rounded-full transition-all duration-100"
                        style={{ 
                            width: `${progress}%`,
                            boxShadow: 'var(--c-primary-glow)'
                        }}
                    ></div>
                </div>
            </div>
            <span className="text-sm text-[var(--c-text-secondary)] w-12 text-left">{formatTime(duration)}</span>
        </div>
    );
};