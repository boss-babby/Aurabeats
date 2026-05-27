import React from 'react';
import { Album, AppView } from '../types';
import { ContentGrid } from '../components/ContentGrid';
import { AlbumCard } from '../components/AlbumCard';

interface AlbumsViewProps {
    albums: Album[];
    setView: (view: AppView) => void;
}

export const AlbumsView: React.FC<AlbumsViewProps> = ({ albums, setView }) => {
    return (
        <div className="p-4 md:p-8">
            <h1 className="text-3xl md:text-4xl font-bold mb-8" style={{ textShadow: 'var(--c-primary-glow)' }}>All Albums</h1>
            <ContentGrid>
                {albums.map(album => (
                    <AlbumCard key={album.name} album={album} onClick={() => setView({ type: 'album', id: album.name })} />
                ))}
            </ContentGrid>
        </div>
    );
};
