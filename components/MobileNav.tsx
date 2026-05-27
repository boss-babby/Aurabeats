import React from 'react';
import { Home, Search, Library } from 'lucide-react';
import { AppView } from '../types';

interface MobileNavProps {
    currentView: AppView;
    setView: (view: AppView) => void;
}

const NavItem: React.FC<{
    label: string;
    icon: React.ReactNode;
    isActive: boolean;
    onClick: () => void;
}> = ({ label, icon, isActive, onClick }) => {
    return (
        <button onClick={onClick} className={`flex flex-col items-center justify-center gap-1 w-full transition-colors ${isActive ? 'text-[var(--c-primary)]' : 'text-[var(--c-text-secondary)]'}`}>
            {icon}
            <span className="text-xs font-medium">{label}</span>
        </button>
    );
}

export const MobileNav: React.FC<MobileNavProps> = ({ currentView, setView }) => {
    return (
        <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-[var(--c-glass-bg)]/80 backdrop-blur-lg border-t border-[var(--c-glass-border)]">
            <div className="flex justify-around items-center h-16">
                <NavItem 
                    label="Home"
                    icon={<Home />}
                    isActive={currentView.type === 'home'}
                    onClick={() => setView({ type: 'home' })}
                />
                 <NavItem 
                    label="Search"
                    icon={<Search />}
                    isActive={currentView.type === 'search'}
                    onClick={() => setView({ type: 'search' })}
                />
                 <NavItem 
                    label="Your Library"
                    icon={<Library />}
                    isActive={currentView.type === 'library' || currentView.type === 'playlist'}
                    onClick={() => setView({ type: 'library' })}
                />
            </div>
        </div>
    );
};