import React from 'react';
import { Album, UserPlaylist } from '../types';
import { Music, Play } from 'lucide-react';
import { TrackList } from '../components/TrackList';
import { usePlayer } from '../contexts/PlayerContext';
import { motion } from 'framer-motion';

interface AlbumViewProps {
    album: Album;
    allPlaylists: UserPlaylist[];
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
}

export const AlbumView: React.FC<AlbumViewProps> = ({ album, allPlaylists, addTrackToPlaylist }) => {
    const { setCurrentTrackById } = usePlayer();

    const handlePlayAlbum = () => {
        if (album.tracks.length > 0) {
            setCurrentTrackById(album.tracks[0].id, album.tracks);
        }
    };

    return (
        <div className="p-8">
            <div className="flex flex-col md:flex-row items-start md:items-end gap-6 mb-8">
                <div className="w-48 h-48 flex-shrink-0 rounded-lg shadow-2xl overflow-hidden bg-black/20">
                    {album.picture ? (
                        <img src={album.picture} alt={album.name} className="w-full h-full object-cover"/>
                    ) : (
                        <div className="w-full h-full flex items-center justify-center">
                            <Music size={64} className="text-[var(--c-text-secondary)]"/>
                        </div>
                    )}
                </div>
                <div className="flex-1">
                    <p className="text-sm font-bold">Album</p>
                    <h1 className="text-4xl md:text-6xl font-extrabold" style={{ textShadow: 'var(--c-primary-glow)' }}>{album.name}</h1>
                    <p className="text-lg mt-2 text-[var(--c-text-secondary)]">{album.artist}</p>
                </div>
                <motion.button
                    onClick={handlePlayAlbum}
                    className="bg-[var(--c-primary)] text-[var(--c-text-on-primary)] rounded-full p-4 flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                    style={{boxShadow: 'var(--c-primary-glow)'}}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                >
                    <Play size={32} className="fill-current ml-1" />
                </motion.button>
            </div>
            <TrackList 
                tracks={album.tracks}
                allPlaylists={allPlaylists}
                addTrackToPlaylist={addTrackToPlaylist}
            />
        </div>
    );
};