import React, { useState } from 'react';
import { UserPlaylist, AppView } from '../types';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, Plus, UploadCloud } from 'lucide-react';
import { PlaylistModal } from '../components/PlaylistModal';

interface LibraryViewProps {
    userPlaylists: UserPlaylist[];
    setView: (view: AppView) => void;
    createPlaylist: (name: string) => void;
    onFileUpload: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = (props) => {
    const [isModalOpen, setIsModalOpen] = useState(false);

    return (
        <>
            <div className="p-4 md:p-8">
                <div className="mb-6">
                    <h1 className="text-3xl font-bold mb-4">Your Library</h1>
                     <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={props.onFileUpload}
                        className="w-full flex items-center justify-center gap-2 bg-[var(--c-primary)]/20 text-[var(--c-text-primary)] py-3 rounded-lg font-semibold transition-all cursor-pointer"
                    >
                        <UploadCloud size={20} />
                        Upload Local Files
                    </motion.button>
                </div>
                
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-semibold">Playlists</h2>
                    <button onClick={() => setIsModalOpen(true)} className="p-2 text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]">
                        <Plus />
                    </button>
                </div>
                
                 {props.userPlaylists.length > 0 ? (
                    <ul>
                        <AnimatePresence>
                        {props.userPlaylists.map(playlist => (
                            <motion.li 
                                key={playlist.id}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer group transition-colors hover:bg-white/5`}
                                onClick={() => props.setView({ type: 'playlist', id: playlist.id })}
                            >
                                <div className="w-16 h-16 bg-[var(--c-primary)]/20 rounded-md flex items-center justify-center">
                                    <Music className="text-[var(--c-primary)]" size={32} />
                                </div>
                                <div className="flex-1 overflow-hidden">
                                    <p className="font-semibold truncate text-[var(--c-text-primary)] text-lg">{playlist.name}</p>
                                    <p className="text-sm text-[var(--c-text-secondary)]">Playlist • {playlist.trackIds.length} songs</p>
                                </div>
                            </motion.li>
                        ))}
                        </AnimatePresence>
                    </ul>
                ) : (
                     <div className="text-center text-md text-[var(--c-text-secondary)] mt-12 px-4">
                        <p>Your created playlists will appear here.</p>
                    </div>
                )}
            </div>
             <PlaylistModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onCreate={(name) => {
                    props.createPlaylist(name);
                    setIsModalOpen(false);
                }}
            />
        </>
    );
};
