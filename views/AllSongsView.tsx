import React from 'react';
import { Track, UserPlaylist } from '../types';
import { TrackList } from '../components/TrackList';

interface AllSongsViewProps {
    tracks: Track[];
    allPlaylists: UserPlaylist[];
    addTrackToPlaylist: (playlistId: string, trackId: string) => void;
}

export const AllSongsView: React.FC<AllSongsViewProps> = ({ tracks, allPlaylists, addTrackToPlaylist }) => {
    return (
        <div className="p-4 md:p-8">
            <h1 className="text-3xl md:text-4xl font-bold mb-8" style={{ textShadow: 'var(--c-primary-glow)' }}>All Songs</h1>
            <TrackList
                tracks={tracks}
                allPlaylists={allPlaylists}
                addTrackToPlaylist={addTrackToPlaylist}
            />
        </div>
    );
};
