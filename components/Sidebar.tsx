import React, { useState } from 'react';
import { UserPlaylist, AppView } from '../types';
import { Home, Search, Library, Plus, Music, Users, Disc, Settings, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { PlaylistModal } from './PlaylistModal';

interface SidebarProps {
    currentView: AppView;
    setView: (view: AppView) => void;
    userPlaylists: UserPlaylist[];
    createPlaylist: (name: string) => void;
    isOpen: boolean;
    onClose: () => void;
}

const NavItem: React.FC<{ view: AppView, icon: React.ReactNode, label: string, currentView: AppView, onClick: (view: AppView) => void }> = ({ view, icon, label, currentView, onClick }) => {
    const isActive = currentView.type === view.type;
    return (
        <button
            onClick={() => onClick(view)}
            className={`flex items-center gap-4 px-4 py-2 w-full text-left rounded-lg transition-colors ${isActive ? 'bg-[var(--c-primary)]/20 text-[var(--c-text-primary)] font-bold' : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]'}`}
        >
            {icon}
            <span>{label}</span>
        </button>
    );
};

const SidebarContent: React.FC<Omit<SidebarProps, 'isOpen' | 'onClose'>> = (props) => {
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleNavigation = (view: AppView) => {
        props.setView(view);
    };

    const isPlaylistActive = (playlistId: string) => {
        return props.currentView.type === 'playlist' && props.currentView.id === playlistId;
    }

    return (
        <>
            <div className="relative z-10 bg-[var(--c-glass-bg)]/80 backdrop-blur-sm border border-[var(--c-glass-border)] rounded-lg p-2 mb-2">
                <h1 className="text-2xl font-bold text-center my-2 lg:block hidden" style={{ textShadow: 'var(--c-primary-glow)' }}>AuraBeat</h1>
                <NavItem view={{ type: 'home' }} icon={<Home />} label="Home" currentView={props.currentView} onClick={handleNavigation}/>
                <NavItem view={{ type: 'search' }} icon={<Search />} label="Search" currentView={props.currentView} onClick={handleNavigation}/>
                <NavItem view={{ type: 'settings' }} icon={<Settings />} label="Settings" currentView={props.currentView} onClick={handleNavigation}/>
            </div>
            <div className="flex-1 flex flex-col bg-[var(--c-glass-bg)]/80 backdrop-blur-sm border border-[var(--c-glass-border)] rounded-lg p-2 overflow-hidden">
                <div className="flex justify-between items-center px-4 py-2">
                    <div className="flex items-center gap-2 text-[var(--c-text-secondary)]">
                        <Library />
                        <h2 className="font-bold">Your Library</h2>
                    </div>
                    <button onClick={() => setIsModalOpen(true)} className="text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]">
                        <Plus />
                    </button>
                </div>
                
                <div className="px-2 mt-2 space-y-1">
                    <NavItem view={{ type: 'songs' }} icon={<Music />} label="All Songs" currentView={props.currentView} onClick={handleNavigation}/>
                    <NavItem view={{ type: 'artists' }} icon={<Users />} label="Artists" currentView={props.currentView} onClick={handleNavigation}/>
                    <NavItem view={{ type: 'albums' }} icon={<Disc />} label="Albums" currentView={props.currentView} onClick={handleNavigation}/>
                </div>


                <div className="flex-1 overflow-y-auto mt-4 pr-1 border-t border-[var(--c-glass-border)] pt-2">
                    {props.userPlaylists.length > 0 ? (
                        <ul>
                            <AnimatePresence>
                            {props.userPlaylists.map(playlist => (
                                <motion.li 
                                    key={playlist.id}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 10 }}
                                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer group transition-colors ${isPlaylistActive(playlist.id) ? 'bg-white/10' : 'hover:bg-white/5'}`}
                                    onClick={() => handleNavigation({ type: 'playlist', id: playlist.id })}
                                >
                                    <div className="w-12 h-12 bg-[var(--c-primary)]/20 rounded-md flex items-center justify-center">
                                        <Music className="text-[var(--c-primary)]" />
                                    </div>
                                    <div className="flex-1 overflow-hidden">
                                        <p className={`font-semibold truncate ${isPlaylistActive(playlist.id) ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-primary)]'}`}>{playlist.name}</p>
                                        <p className="text-sm text-[var(--c-text-secondary)]">Playlist</p>
                                    </div>
                                </motion.li>
                            ))}
                            </AnimatePresence>
                        </ul>
                    ) : (
                         <div className="text-center text-sm text-[var(--c-text-secondary)] mt-8 px-4">
                            <p>Create your first playlist to see it here!</p>
                        </div>
                    )}
                </div>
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

export const Sidebar: React.FC<SidebarProps> = (props) => {
    
    return (
        <>
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex flex-col w-64 flex-shrink-0 h-full bg-black/30 p-2 z-30 relative">
                <SidebarContent {...props} />
            </aside>
            
            {/* Mobile Sidebar (Overlay) */}
            <AnimatePresence>
                {props.isOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3 }}
                            className="fixed inset-0 bg-black/60 z-30 lg:hidden"
                            onClick={props.onClose}
                        />
                        <motion.aside
                            initial={{ x: '-100%' }}
                            animate={{ x: '0%' }}
                            exit={{ x: '-100%' }}
                            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                            className="fixed top-0 left-0 bottom-0 w-64 h-full bg-[var(--c-bg-start)] p-2 z-40 lg:hidden flex flex-col"
                        >
                             <button onClick={props.onClose} className="absolute top-2 right-2 p-2 text-white/70 hover:text-white z-50">
                                <X />
                             </button>
                             <SidebarContent {...props} setView={(view) => { props.setView(view); props.onClose(); }}/>
                        </motion.aside>
                    </>
                )}
            </AnimatePresence>
        </>
    );
};