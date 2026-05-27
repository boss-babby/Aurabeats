import React, { createContext, useState, useContext, ReactNode, useMemo, useEffect, useCallback } from 'react';
import { Theme } from '../types';
import { THEMES, DEFAULT_THEME } from '../constants';
import { usePlayer } from './PlayerContext';
import { extractColorsFromImage } from '../services/colorService';

interface ThemeContextType {
  theme: Theme;
  setThemeById: (id: string) => void;
  themes: Theme[];
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeContextProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const { currentTrack } = usePlayer();

  const applyDynamicColors = useCallback((colors: { bgStart: string; bgEnd: string; primary: string; }) => {
    const root = document.documentElement;
    root.style.setProperty('--c-bg-start', colors.bgStart);
    root.style.setProperty('--c-bg-end', colors.bgEnd);
    root.style.setProperty('--c-primary', colors.primary);
    
    // FIX: Extract RGB values from the primary color string for use in rgba()
    const rgbMatch = colors.primary.match(/\d+/g);
    if (rgbMatch && rgbMatch.length === 3) {
        root.style.setProperty('--c-primary-rgb', rgbMatch.join(', '));
    }

    root.style.setProperty('--c-primary-glow', `0 0 15px 0 ${colors.primary}, 0 0 5px 0 ${colors.primary}`);
    root.classList.remove('theme-dark-glass', 'theme-light-glass');
  }, []);

  const clearDynamicColors = useCallback(() => {
    const root = document.documentElement;
    root.style.removeProperty('--c-bg-start');
    root.style.removeProperty('--c-bg-end');
    root.style.removeProperty('--c-primary');
    root.style.removeProperty('--c-primary-glow');
    root.style.removeProperty('--c-primary-rgb'); // Also clear the rgb property
    if (theme.id === 'LIGHT_GLASS') {
      root.className = 'theme-light-glass';
    } else {
      root.className = 'theme-dark-glass';
    }
  }, [theme.id]);

  useEffect(() => {
    if (theme.id === 'AUTO' && currentTrack?.picture) {
      extractColorsFromImage(currentTrack.picture).then(colors => {
        if (colors) {
          applyDynamicColors(colors);
        } else {
          clearDynamicColors();
        }
      });
    } else {
      clearDynamicColors();
    }
  }, [theme.id, currentTrack?.picture, applyDynamicColors, clearDynamicColors]);
  
  const setThemeById = (id: string) => {
    const newTheme = THEMES.find(t => t.id === id);
    if(newTheme) {
        setTheme(newTheme);
    }
  };

  const value = useMemo(() => ({
    theme,
    setThemeById,
    themes: THEMES,
  }), [theme]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};