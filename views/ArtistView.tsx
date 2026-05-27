import React from 'react';
import { Artist, UserPlaylist } from '../types';
import { User, Play } from 'lucide-react';
import { TrackList } from '../components/TrackList';
import { usePlayer } from '../contexts/PlayerContext';
import { motion } from 'framer-motion';

interface ArtistViewProps {
    artist: Artist;
    allPlaylists: UserPlaylist[];
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
}

export const ArtistView: React.FC<ArtistViewProps> = ({ artist, allPlaylists, addTrackToPlaylist }) => {
    const { setCurrentTrackById } = usePlayer();

    const handlePlayArtist = () => {
        if (artist.tracks.length > 0) {
            setCurrentTrackById(artist.tracks[0].id, artist.tracks);
        }
    };
    
    return (
        <div className="p-8">
            <div className="flex flex-col md:flex-row items-start md:items-end gap-6 mb-8">
                <div className="w-48 h-48 flex-shrink-0 rounded-full shadow-2xl overflow-hidden bg-black/20">
                     {artist.picture ? (
                        <img src={artist.picture} alt={artist.name} className="w-full h-full object-cover"/>
                    ) : (
                        <div className="w-full h-full flex items-center justify-center">
                            <User size={64} className="text-[var(--c-text-secondary)]"/>
                        </div>
                    )}
                </div>
                <div className="flex-1">
                    <p className="text-sm font-bold">Artist</p>
                    <h1 className="text-4xl md:text-6xl font-extrabold" style={{ textShadow: 'var(--c-primary-glow)' }}>{artist.name}</h1>
                </div>
                 <motion.button
                    onClick={handlePlayArtist}
                    className="bg-[var(--c-primary)] text-[var(--c-text-on-primary)] rounded-full p-4 flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                    style={{boxShadow: 'var(--c-primary-glow)'}}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                >
                    <Play size={32} className="fill-current ml-1" />
                </motion.button>
            </div>
             <TrackList 
                tracks={artist.tracks} 
                allPlaylists={allPlaylists}
                addTrackToPlaylist={addTrackToPlaylist}
            />
        </div>
    );
};