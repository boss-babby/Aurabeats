export interface ScoredValue {
  value: string;
  score: number;
}

export interface StructuredAiTags {
  genre: ScoredValue;
  subGenre?: ScoredValue;
  moods: ScoredValue[];
  instruments: ScoredValue[];
  vocalStyle?: ScoredValue;
  era?: ScoredValue;
}


export interface Track {
  id: string; // Unique identifier, can be the `src` for local files or `file_id` for Telegram
  title: string;
  artist: string;
  album: string;
  picture: string | null;
  src: string;
  lyrics: string | null;
  duration?: number; // Duration in seconds
  ai_tags?: string; // JSON string of StructuredAiTags
}

export interface Artist {
    name: string;
    picture: string | null;
    tracks: Track[];
}

export interface Album {
    name: string;
    artist: string;
    picture: string | null;
    tracks: Track[];
}

export interface UserPlaylist {
    id: string; // e.g., created timestamp
    name: string;
    trackIds: string[]; // Store track IDs
}

export interface Theme {
  id: string;
  name: string;
}

export enum VisualizerStyle {
  BARS = 'BARS',
  WAVEFORM = 'WAVEFORM',
  CIRCLE = 'CIRCLE',
  RADIAL = 'RADIAL',
  PLEXUS = 'PLEXUS',
}

export interface TelegramFile {
  file_id: string;
  file_name: string;
}

export interface SystemStatus {
  status: 'idle' | 'syncing' | 'enhancing_metadata' | 'tagging' | 'retagging_all';
  message: string;
  progress: {
    current: number;
    total: number;
  };
}

type RecommendationView =
  | { type: 'recommendations'; title: string; items: Track[]; itemType: 'track' }
  | { type: 'recommendations'; title: string; items: Album[]; itemType: 'album' }
  | { type: 'recommendations'; title: string; items: Artist[]; itemType: 'artist' };

export type AppView = 
    | { type: 'home' }
    | { type: 'search' }
    | { type: 'library' }
    | { type: 'album', id: string }
    | { type: 'artist', id: string }
    | { type: 'playlist', id: string }
    | { type: 'nowPlaying' }
    | { type: 'settings' }
    | { type: 'songs' }
    | { type: 'albums' }
    | { type: 'artists' }
    | { type: 'details' } // For showing AI tags and other info
    | RecommendationView;