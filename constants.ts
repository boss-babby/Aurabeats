import { Theme, VisualizerStyle } from './types';

export const THEMES: Theme[] = [
  { id: 'DARK_GLASS', name: 'Dark Glass' },
  { id: 'LIGHT_GLASS', name: 'Light Glass' },
  { id: 'AUTO', name: 'Auto (Album Art)' },
];

export const VISUALIZER_OPTIONS = [
  { id: VisualizerStyle.PLEXUS, name: 'Neon Plexus' },
  { id: VisualizerStyle.WAVEFORM, name: 'Neon Waveform' },
  { id: VisualizerStyle.RADIAL, name: 'Neon Radial' },
  { id: VisualizerStyle.BARS, name: 'Neon Bars' },
  { id: VisualizerStyle.CIRCLE, name: 'Neon Circles' },
];

export const DEFAULT_THEME = THEMES[0];

export const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL as string) || 'http://localhost:3001';
