import React from 'react';
import { motion } from 'framer-motion';
import { Artist } from '../types';
import { User } from 'lucide-react';

interface ArtistCardProps {
    artist: Artist;
    onClick: () => void;
}

export const ArtistCard: React.FC<ArtistCardProps> = ({ artist, onClick }) => {
    return (
        <motion.div
            onClick={onClick}
            className="bg-white/5 p-4 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            whileHover={{ scale: 1.03 }}
        >
            <div className="aspect-square rounded-full overflow-hidden mb-4 shadow-lg bg-black/20">
                {artist.picture ? (
                    <img src={artist.picture} alt={artist.name} className="w-full h-full object-cover"/>
                ) : (
                    <div className="w-full h-full flex items-center justify-center">
                        <User size={48} className="text-[var(--c-text-secondary)]"/>
                    </div>
                )}
            </div>
            <p className="font-bold text-center truncate">{artist.name}</p>
            <p className="text-sm text-center text-[var(--c-text-secondary)]">Artist</p>
        </motion.div>
    );
};
