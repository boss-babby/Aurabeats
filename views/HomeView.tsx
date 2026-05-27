import React, { useState, useEffect, useMemo } from 'react';
import { Album, Artist, AppView, Track } from '../types';
import { ContentGrid } from '../components/ContentGrid';
import { AlbumCard } from '../components/AlbumCard';
import { ArtistCard } from '../components/ArtistCard';
import { TrackCard } from '../components/TrackCard';
import { getGeneralRecommendations, getRelatedTracks } from '../services/recommendationService';
import { Loader2 } from 'lucide-react';
import { processTracks } from '../services/musicService';

interface HomeViewProps {
    setView: (view: AppView) => void;
    listeningHistory: string[];
    lastPlayedTrack: Track | null;
}

export const HomeView: React.FC<HomeViewProps> = ({ setView, listeningHistory, lastPlayedTrack }) => {
    const [generalRecommendations, setGeneralRecommendations] = useState<Track[]>([]);
    const [isGeneralLoading, setIsGeneralLoading] = useState(false);
    
    const [relatedTracks, setRelatedTracks] = useState<Track[]>([]);
    const [isRelatedLoading, setIsRelatedLoading] = useState(false);

    useEffect(() => {
        setIsGeneralLoading(true);
        getGeneralRecommendations(listeningHistory)
            .then(setGeneralRecommendations)
            .finally(() => setIsGeneralLoading(false));
    }, [listeningHistory]);

    useEffect(() => {
        if (lastPlayedTrack) {
            setIsRelatedLoading(true);
            getRelatedTracks(lastPlayedTrack.id)
                .then(setRelatedTracks)
                .finally(() => setIsRelatedLoading(false));
        } else {
            setRelatedTracks([]);
        }
    }, [lastPlayedTrack]);

    const recommendedArtists = useMemo(() => {
        if(generalRecommendations.length === 0) return [];
        const { artists } = processTracks(generalRecommendations);
        return Object.values(artists).sort((a,b) => b.tracks.length - a.tracks.length);
    }, [generalRecommendations]);

    const recommendedAlbums = useMemo(() => {
        if(generalRecommendations.length === 0) return [];
        const { albums } = processTracks(generalRecommendations);
        return Object.values(albums).sort((a,b) => b.tracks.length - a.tracks.length);
    }, [generalRecommendations]);

    const renderSectionHeader = (title: string, onShowAll?: () => void) => (
        <div className="flex justify-between items-end mb-4">
            <h2 className="text-3xl font-bold">{title}</h2>
            {onShowAll && (
                <button 
                    onClick={onShowAll} 
                    className="text-sm font-bold text-[var(--c-text-secondary)] hover:text-[var(--c-primary)] hover:underline transition-colors"
                >
                    Show all
                </button>
            )}
        </div>
    );

    return (
        <div className="p-4 md:p-8">
            {isRelatedLoading ? (
                <div className="flex items-center justify-center h-48">
                    <Loader2 size={32} className="animate-spin text-[var(--c-primary)]" />
                </div>
            ) : relatedTracks.length > 0 && lastPlayedTrack && (
                <section className="mb-12">
                    {renderSectionHeader(
                        `Because you listened to ${lastPlayedTrack.title}`,
                        relatedTracks.length > 8 ? () => setView({ type: 'recommendations', title: `Because you listened to ${lastPlayedTrack.title}`, items: relatedTracks, itemType: 'track' }) : undefined
                    )}
                    <ContentGrid>
                        {relatedTracks.slice(0, 8).map(track => (
                            <TrackCard key={`related-${track.id}`} track={track} />
                        ))}
                    </ContentGrid>
                </section>
            )}

            {isGeneralLoading ? (
                 <div className="flex items-center justify-center h-48">
                    <Loader2 size={32} className="animate-spin text-[var(--c-primary)]" />
                </div>
            ) : generalRecommendations.length > 0 && (
                <>
                    <section className="mb-12">
                        {renderSectionHeader(
                            'Recommended For You',
                            generalRecommendations.length > 8 ? () => setView({ type: 'recommendations', title: 'Recommended For You', items: generalRecommendations, itemType: 'track' }) : undefined
                        )}
                        <p className="text-[var(--c-text-secondary)] mb-4 -mt-2">Tracks picked just for you based on your listening habits.</p>
                        <ContentGrid>
                            {generalRecommendations.slice(0, 8).map(track => (
                                <TrackCard key={`general-${track.id}`} track={track} />
                            ))}
                        </ContentGrid>
                    </section>
                    
                    {recommendedAlbums.length > 0 && (
                         <section className="mb-12">
                            {renderSectionHeader(
                                'Recommended Albums',
                                recommendedAlbums.length > 8 ? () => setView({ type: 'recommendations', title: 'Recommended Albums', items: recommendedAlbums, itemType: 'album' }) : undefined
                            )}
                            <ContentGrid>
                                {recommendedAlbums.slice(0, 8).map(album => (
                                    <AlbumCard key={album.name} album={album} onClick={() => setView({ type: 'album', id: album.name })} />
                                ))}
                            </ContentGrid>
                        </section>
                    )}
                    
                    {recommendedArtists.length > 0 && (
                        <section>
                            {renderSectionHeader(
                                'Recommended Artists',
                                recommendedArtists.length > 8 ? () => setView({ type: 'recommendations', title: 'Recommended Artists', items: recommendedArtists, itemType: 'artist' }) : undefined
                            )}
                            <ContentGrid>
                                {recommendedArtists.slice(0, 8).map(artist => (
                                    <ArtistCard key={artist.name} artist={artist} onClick={() => setView({ type: 'artist', id: artist.name })} />
                                ))}
                            </ContentGrid>
                        </section>
                    )}
                </>
            )}
        </div>
    );
};