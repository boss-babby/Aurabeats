import React, { useState, useRef, useEffect } from 'react';
import { Track, UserPlaylist } from '../types';
import { usePlayer } from '../contexts/PlayerContext';
import { Play, Pause, Clock, MoreHorizontal, PlusCircle, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface TrackListProps {
    tracks: Track[];
    context?: { type: 'playlist', id: string };
    allPlaylists?: UserPlaylist[];
    addTrackToPlaylist?: (playlistId: string, trackId: string) => void;
    removeTrackFromPlaylist?: (playlistId: string, trackId: string) => void;
}

const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '?:??';
    const floorSeconds = Math.floor(seconds);
    const min = Math.floor(floorSeconds / 60);
    const sec = floorSeconds % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
};

export const TrackList: React.FC<TrackListProps> = (props) => {
    const { currentTrack, isPlaying, setCurrentTrackById, play, pause } = usePlayer();
    const [activeContextMenu, setActiveContextMenu] = useState<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setActiveContextMenu(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handlePlay = (trackId: string) => {
        if (currentTrack?.id === trackId) {
            isPlaying ? pause() : play();
        } else {
            setCurrentTrackById(trackId, props.tracks);
        }
    };
    
    const toggleContextMenu = (trackId: string) => {
        setActiveContextMenu(activeContextMenu === trackId ? null : trackId);
    };

    return (
        <div>
            <div className="grid grid-cols-[auto_1fr_auto] gap-4 items-center text-[var(--c-text-secondary)] px-4 py-2 border-b border-white/10 mb-2">
                <div className="text-center">#</div>
                <div>Title</div>
                <div className="justify-self-end"><Clock size={16} /></div>
            </div>
            <ul>
                {props.tracks.map((track, index) => {
                    const isActive = currentTrack?.id === track.id;
                    const isTrackPlaying = isActive && isPlaying;
                    
                    return (
                        <li key={track.id} className="grid grid-cols-[auto_1fr_auto] gap-4 items-center p-2 px-4 rounded-lg group hover:bg-white/5 transition-colors">
                            <div className="flex items-center justify-center relative w-8">
                                <span className={`group-hover:hidden ${isActive ? 'hidden' : ''}`}>{index + 1}</span>
                                <button onClick={() => handlePlay(track.id)} className={`absolute inset-0 items-center justify-center bg-transparent ${isActive ? 'flex' : 'hidden group-hover:flex'}`}>
                                    {isTrackPlaying ? <Pause size={20} className="text-[var(--c-primary)]"/> : <Play size={20} />}
                                </button>
                            </div>
                            <div className="flex items-center gap-4">
                                <div className="font-semibold" style={isActive ? {color: 'var(--c-primary)'} : {}}>{track.title}</div>
                                <div className="text-sm text-[var(--c-text-secondary)]">{track.artist}</div>
                            </div>
                            <div className="flex items-center gap-4 justify-self-end">
                                <div className="relative">
                                    <button onClick={() => toggleContextMenu(track.id)} className="text-[var(--c-text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity">
                                        <MoreHorizontal />
                                    </button>
                                     <AnimatePresence>
                                     {activeContextMenu === track.id && (
                                         <motion.div
                                            ref={menuRef}
                                            initial={{ opacity: 0, scale: 0.9 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0.9 }}
                                            className="absolute right-0 bottom-full mb-2 w-48 bg-[var(--c-glass-bg)] backdrop-blur-lg border border-[var(--c-glass-border)] rounded-md shadow-2xl z-20 py-1"
                                         >
                                             {props.context?.type === 'playlist' && props.removeTrackFromPlaylist && (
                                                 <button onClick={() => { props.removeTrackFromPlaylist!(props.context!.id, track.id); setActiveContextMenu(null); }} className="w-full text-left px-3 py-2 text-sm flex items-center gap-2 hover:bg-white/10">
                                                    <Trash2 size={16}/> Remove from playlist
                                                 </button>
                                             )}
                                             {props.context?.type === 'playlist' && props.removeTrackFromPlaylist && props.allPlaylists && props.allPlaylists.length > 0 && (
                                                 <div className="border-t border-white/10 my-1"></div>
                                             )}
                                             {props.allPlaylists && props.addTrackToPlaylist && props.allPlaylists.map(p => {
                                                  const isAlreadyInPlaylist = p.trackIds.includes(track.id);
                                                  return (
                                                      <button 
                                                        key={p.id} 
                                                        onClick={() => {
                                                            if (!isAlreadyInPlaylist) {
                                                                props.addTrackToPlaylist!(p.id, track.id);
                                                            }
                                                            setActiveContextMenu(null); 
                                                        }}
                                                        disabled={isAlreadyInPlaylist}
                                                        className="w-full text-left px-3 py-2 text-sm flex items-center gap-2 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                                                      >
                                                          <PlusCircle size={16}/> Add to {p.name}
                                                      </button>
                                                  );
                                             })}
                                         </motion.div>
                                     )}
                                     </AnimatePresence>
                                </div>
                                <span className="text-sm">{track.duration ? formatTime(track.duration) : 'N/A'}</span>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};