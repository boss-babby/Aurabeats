import React from 'react';
import { Track, Album, Artist, AppView } from '../types';
import { ContentGrid } from '../components/ContentGrid';
import { TrackCard } from '../components/TrackCard';
import { AlbumCard } from '../components/AlbumCard';
import { ArtistCard } from '../components/ArtistCard';

type RecommendationsViewProps = 
    | { itemType: 'track', items: Track[], setView: (view: AppView) => void, title: string }
    | { itemType: 'album', items: Album[], setView: (view: AppView) => void, title: string }
    | { itemType: 'artist', items: Artist[], setView: (view: AppView) => void, title: string }


export const RecommendationsView: React.FC<RecommendationsViewProps> = (props) => {
    
    const renderItems = () => {
        switch(props.itemType) {
            case 'track':
                return props.items.map(item => <TrackCard key={item.id} track={item} />);
            case 'album':
                return props.items.map(item => <AlbumCard key={item.name} album={item} onClick={() => props.setView({ type: 'album', id: item.name })} />);
            case 'artist':
                 return props.items.map(item => <ArtistCard key={item.name} artist={item} onClick={() => props.setView({ type: 'artist', id: item.name })} />);
            default:
                return null;
        }
    }

    return (
        <div className="p-4 md:p-8">
            <h1 className="text-3xl md:text-4xl font-bold mb-8" style={{ textShadow: 'var(--c-primary-glow)' }}>{props.title}</h1>
            <ContentGrid>
                {renderItems()}
            </ContentGrid>
        </div>
    );
}