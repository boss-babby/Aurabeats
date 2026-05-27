import React from 'react';
import { Artist, AppView } from '../types';
import { ContentGrid } from '../components/ContentGrid';
import { ArtistCard } from '../components/ArtistCard';

interface ArtistsViewProps {
    artists: Artist[];
    setView: (view: AppView) => void;
}

export const ArtistsView: React.FC<ArtistsViewProps> = ({ artists, setView }) => {
    return (
        <div className="p-4 md:p-8">
            <h1 className="text-3xl md:text-4xl font-bold mb-8" style={{ textShadow: 'var(--c-primary-glow)' }}>All Artists</h1>
            <ContentGrid>
                {artists.map(artist => (
                    <ArtistCard key={artist.name} artist={artist} onClick={() => setView({ type: 'artist', id: artist.name })} />
                ))}
            </ContentGrid>
        </div>
    );
};
