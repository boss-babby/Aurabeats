import React, { createContext, useContext, useState, useRef, useEffect, ReactNode, useCallback } from 'react';
import { Track } from '../types';
import { BACKEND_URL } from '../constants';

interface PlayerContextType {
    audioRef: React.RefObject<HTMLAudioElement>;
    analyser: AnalyserNode | null;
    isPlaying: boolean;
    duration: number;
    currentTime: number;
    volume: number;
    isLooping: boolean;
    currentTrack: Track | null;
    play: () => void;
    pause: () => void;
    seek: (time: number) => void;
    setVolume: (volume: number) => void;
    toggleLoop: () => void;
    prev: () => void;
    next: () => void;
    setCurrentTrackById: (id: string, queue?: Track[]) => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

const getResolvedSrc = (src: string): string => {
    if (!src) return '';
    if (src.startsWith('/api/telegram/stream')) {
        return `${BACKEND_URL}${src}`;
    }
    if (src.includes('/api/telegram/stream')) {
        try {
            const urlParams = new URL(src);
            const fileId = urlParams.searchParams.get('file_id');
            return `${BACKEND_URL}/api/telegram/stream?file_id=${fileId}`;
        } catch {
            return src;
        }
    }
    return src;
};

export const PlayerContextProvider: React.FC<{ 
    children: ReactNode, 
    track: Track | null, 
    onNext: () => void, 
    onPrev: () => void,
    setCurrentTrackById: (id: string, queue?: Track[]) => void,
}> = ({ children, track, onNext, onPrev, setCurrentTrackById }) => {
    const audioRef = useRef<HTMLAudioElement>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [volume, setVolumeState] = useState(1);
    const [isLooping, setIsLooping] = useState(false);

    const setupAudioContext = useCallback(() => {
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            analyserRef.current = audioContextRef.current.createAnalyser();
            analyserRef.current.fftSize = 512;
        }
        if (audioRef.current && !sourceRef.current) {
            sourceRef.current = audioContextRef.current.createMediaElementSource(audioRef.current);
            sourceRef.current.connect(analyserRef.current);
            analyserRef.current.connect(audioContextRef.current.destination);
        }
    }, []);

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;

        const setAudioData = () => {
            setDuration(audio.duration);
            setCurrentTime(audio.currentTime);
        }

        const setAudioTime = () => setCurrentTime(audio.currentTime);
        
        const handleEnded = () => {
            if (isLooping) {
                audio.currentTime = 0;
                audio.play();
            } else {
                onNext();
            }
        };

        audio.addEventListener('loadeddata', setAudioData);
        audio.addEventListener('timeupdate', setAudioTime);
        audio.addEventListener('ended', handleEnded);

        return () => {
            audio.removeEventListener('loadeddata', setAudioData);
            audio.removeEventListener('timeupdate', setAudioTime);
            audio.removeEventListener('ended', handleEnded);
        };
    }, [onNext, isLooping]);

    useEffect(() => {
        if(track && audioRef.current) {
            const resolvedSrc = getResolvedSrc(track.src);
            if (audioRef.current.src !== resolvedSrc) {
                audioRef.current.src = resolvedSrc;
                const playPromise = audioRef.current.play();
                if (playPromise !== undefined) {
                    playPromise.then(() => {
                        setIsPlaying(true);
                    }).catch(e => {
                        console.error("Playback failed. This can happen if the user hasn't interacted with the page yet.", e);
                        setIsPlaying(false);
                    });
                }
            }
        }
    }, [track]);

    const play = () => {
        if (!audioContextRef.current) {
            setupAudioContext();
        }
        audioContextRef.current?.resume();
        audioRef.current?.play();
        setIsPlaying(true);
    };

    const pause = () => {
        audioRef.current?.pause();
        setIsPlaying(false);
    };

    const seek = (time: number) => {
        if (audioRef.current) {
            audioRef.current.currentTime = time;
            setCurrentTime(time);
        }
    };

    const setVolume = (vol: number) => {
        if (audioRef.current) {
            audioRef.current.volume = vol;
            setVolumeState(vol);
        }
    };
    
    const toggleLoop = () => {
        setIsLooping(!isLooping);
    };

    return (
        <PlayerContext.Provider value={{
            audioRef,
            analyser: analyserRef.current,
            isPlaying,
            duration,
            currentTime,
            volume,
            isLooping,
            currentTrack: track,
            play,
            pause,
            seek,
            setVolume,
            toggleLoop,
            prev: onPrev,
            next: onNext,
            setCurrentTrackById,
        }}>
            {children}
            <audio ref={audioRef} crossOrigin="anonymous" />
        </PlayerContext.Provider>
    );
};

export const usePlayer = (): PlayerContextType => {
    const context = useContext(PlayerContext);
    if (!context) {
        throw new Error('usePlayer must be used within a PlayerContextProvider');
    }
    return context;
};
