import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus } from 'lucide-react';

interface PlaylistModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCreate: (name: string) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({ isOpen, onClose, onCreate }) => {
    const [name, setName] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onCreate(name);
        setName('');
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ scale: 0.9, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.9, y: 20 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        className="bg-[var(--c-glass-bg)] backdrop-blur-[var(--c-blur)] border border-[var(--c-glass-border)] rounded-2xl p-6 w-full max-w-sm relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button onClick={onClose} className="absolute top-3 right-3 p-2 text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)]">
                            <X size={24} />
                        </button>
                        
                        <h2 className="text-2xl font-bold text-center mb-4">Create Playlist</h2>
                        
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label htmlFor="playlist-name" className="block text-sm font-medium text-[var(--c-text-secondary)] mb-1">Name</label>
                                <input
                                    id="playlist-name"
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="My Awesome Mix"
                                    className="w-full bg-black/20 text-[var(--c-text-primary)] rounded-lg py-2 px-3 border border-[var(--c-glass-border)] focus:outline-none focus:ring-2 focus:ring-[var(--c-primary)]"
                                    required
                                />
                            </div>
                            <motion.button
                                type="submit"
                                className="w-full flex items-center justify-center gap-2 bg-[var(--c-primary)] text-[var(--c-text-on-primary)] py-3 rounded-full font-bold transition-all cursor-pointer disabled:opacity-50"
                                style={{ boxShadow: 'var(--c-primary-glow)' }}
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                            >
                                <Plus size={20} />
                                Create
                            </motion.button>
                        </form>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
