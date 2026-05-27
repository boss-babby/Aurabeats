import React from 'react';
import { UserPlaylist, Track } from '../types';
import { Music, Play } from 'lucide-react';
import { TrackList } from '../components/TrackList';
import { usePlayer } from '../contexts/PlayerContext';
import { motion } from 'framer-motion';

interface PlaylistViewProps {
    playlist: UserPlaylist;
    tracks: Track[];
    allPlaylists: UserPlaylist[];
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
    removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = (props) => {
    const { setCurrentTrackById } = usePlayer();

    const handlePlayPlaylist = () => {
        if (props.tracks.length > 0) {
            setCurrentTrackById(props.tracks[0].id, props.tracks);
        }
    };

    return (
        <div className="p-8">
            <div className="flex flex-col md:flex-row items-start md:items-end gap-6 mb-8">
                <div className="w-48 h-48 flex-shrink-0 rounded-lg shadow-2xl overflow-hidden bg-gradient-to-br from-[var(--c-primary)]/50 to-black/20 flex items-center justify-center">
                    <Music size={64} className="text-white"/>
                </div>
                <div className="flex-1">
                    <p className="text-sm font-bold">Playlist</p>
                    <h1 className="text-4xl md:text-6xl font-extrabold" style={{ textShadow: 'var(--c-primary-glow)' }}>{props.playlist.name}</h1>
                    <p className="text-lg mt-2 text-[var(--c-text-secondary)]">{props.tracks.length} songs</p>
                </div>
                 <motion.button
                    onClick={handlePlayPlaylist}
                    className="bg-[var(--c-primary)] text-[var(--c-text-on-primary)] rounded-full p-4 flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                    style={{boxShadow: 'var(--c-primary-glow)'}}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                >
                    <Play size={32} className="fill-current ml-1" />
                </motion.button>
            </div>
            <TrackList 
                tracks={props.tracks} 
                context={{ type: 'playlist', id: props.playlist.id }}
                allPlaylists={props.allPlaylists}
                addTrackToPlaylist={props.addTrackToPlaylist}
                removeTrackFromPlaylist={props.removeTrackFromPlaylist}
            />
        </div>
    );
};