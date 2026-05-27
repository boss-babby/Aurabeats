import React from 'react';
import { motion } from 'framer-motion';
import { Album } from '../types';
import { Music } from 'lucide-react';

interface AlbumCardProps {
    album: Album;
    onClick: () => void;
}

export const AlbumCard: React.FC<AlbumCardProps> = ({ album, onClick }) => {
    return (
        <motion.div
            onClick={onClick}
            className="bg-white/5 p-4 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            whileHover={{ scale: 1.03 }}
        >
            <div className="aspect-square rounded-md overflow-hidden mb-4 shadow-lg bg-black/20">
                 {album.picture ? (
                    <img src={album.picture} alt={album.name} className="w-full h-full object-cover"/>
                ) : (
                    <div className="w-full h-full flex items-center justify-center">
                        <Music size={48} className="text-[var(--c-text-secondary)]"/>
                    </div>
                )}
            </div>
            <p className="font-bold truncate">{album.name}</p>
            <p className="text-sm text-[var(--c-text-secondary)] truncate">{album.artist}</p>
        </motion.div>
    );
};
