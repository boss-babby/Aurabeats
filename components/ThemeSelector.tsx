import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { Palette } from 'lucide-react';
import { CustomSelect } from './CustomSelect';

export const ThemeSelector: React.FC = () => {
    const { theme, setThemeById, themes } = useTheme();

    const themeOptions = themes.map(t => ({ id: t.id, name: t.name }));

    return (
        <div className="mt-4">
            <CustomSelect
                options={themeOptions}
                value={theme.id}
                onChange={setThemeById}
                labelIcon={<Palette size={16} className="text-[var(--c-text-primary)]" />}
            />
        </div>
    );
};