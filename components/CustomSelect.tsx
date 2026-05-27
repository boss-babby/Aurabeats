import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

interface SelectOption {
    id: string;
    name: string;
}

interface CustomSelectProps {
    options: SelectOption[];
    value: string;
    onChange: (value: string) => void;
    labelIcon?: React.ReactNode;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({ options, value, onChange, labelIcon }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selectRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find(opt => opt.id === value);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const handleSelect = (optionId: string) => {
        onChange(optionId);
        setIsOpen(false);
    };

    return (
        <div className="relative w-full" ref={selectRef}>
            <motion.button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center justify-between w-full bg-black/20 text-[var(--c-text-primary)] text-sm rounded-lg py-2 px-3 border border-[var(--c-glass-border)] hover:border-[var(--c-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--c-primary)] transition-all"
                whileTap={{ scale: 0.98 }}
            >
                <div className="flex items-center gap-2">
                    {labelIcon}
                    <span className="truncate">{selectedOption?.name || 'Select...'}</span>
                </div>
                <motion.div
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                >
                    <ChevronDown size={16} />
                </motion.div>
            </motion.button>
            <AnimatePresence>
                {isOpen && (
                    <motion.ul
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2 }}
                        className="absolute z-50 w-full mt-1 bg-[var(--c-glass-bg)] backdrop-blur-[var(--c-blur)] border border-[var(--c-glass-border)] rounded-lg shadow-lg overflow-hidden"
                    >
                        {options.map(option => (
                            <li
                                key={option.id}
                                onClick={() => handleSelect(option.id)}
                                className={`px-3 py-2 text-sm cursor-pointer transition-colors ${
                                    value === option.id 
                                    ? 'text-[var(--c-primary)] font-semibold bg-[var(--c-primary)]/10' 
                                    : 'text-[var(--c-text-secondary)] hover:text-[var(--c-text-primary)] hover:bg-white/10'
                                }`}
                            >
                                {option.name}
                            </li>
                        ))}
                    </motion.ul>
                )}
            </AnimatePresence>
        </div>
    );
};