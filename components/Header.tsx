import React from 'react';
import { Menu, ChevronLeft } from 'lucide-react';
import { AppView } from '../types';
import { motion, AnimatePresence } from 'framer-motion';

interface HeaderProps {
    onMenuClick: () => void;
    onBack: () => void;
    canGoBack: boolean;
    currentView: AppView;
}

const getTitle = (view: AppView): string => {
    switch (view.type) {
        case 'home': return 'Home';
        case 'search': return 'Search';
        case 'library': return 'Library';
        case 'settings': return 'Settings';
        case 'songs': return 'All Songs';
        case 'albums': return 'All Albums';
        case 'artists': return 'All Artists';
        case 'recommendations': return view.title;
        default: return '';
    }
}

export const Header: React.FC<HeaderProps> = ({ onMenuClick, onBack, canGoBack, currentView }) => {
    return (
        <header className="h-16 p-2 flex items-center bg-gradient-to-b from-[var(--c-bg-start)] to-transparent z-20 absolute top-0 left-0 right-0">
            <div className="flex items-center">
                <button onClick={onMenuClick} className="p-2 text-white/80 hover:text-white lg:hidden">
                    <Menu size={28} />
                </button>
                <AnimatePresence>
                    {canGoBack && (
                         <motion.button 
                            initial={{ opacity: 0, scale: 0.5 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.5 }}
                            onClick={onBack} 
                            className="p-2 text-white/80 hover:text-white"
                        >
                            <ChevronLeft size={28} />
                        </motion.button>
                    )}
                </AnimatePresence>
            </div>
             <AnimatePresence mode="wait">
                <motion.div
                    key={getTitle(currentView)}
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1 text-center font-bold text-lg pointer-events-none"
                >
                    {getTitle(currentView)}
                </motion.div>
            </AnimatePresence>
            <div className="w-16"></div>
        </header>
    );
};