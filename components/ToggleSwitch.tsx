import React from 'react';
import { motion, Transition } from 'framer-motion';

interface ToggleSwitchProps {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ id, checked, onChange }) => {
    const spring: Transition = {
        type: 'spring',
        stiffness: 700,
        damping: 30,
    };

    return (
        <div
            className={`flex items-center w-12 h-7 rounded-full cursor-pointer transition-colors ${
                checked ? 'bg-[var(--c-primary)] justify-end' : 'bg-black/30 justify-start'
            }`}
            onClick={() => onChange(!checked)}
            style={{
                boxShadow: checked ? 'var(--c-primary-glow)' : 'none'
            }}
        >
            <motion.div
                className="w-5 h-5 bg-white rounded-full mx-1"
                layout
                transition={spring}
            />
             <input type="checkbox" id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} className="hidden" />
        </div>
    );
};
