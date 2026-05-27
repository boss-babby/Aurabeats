import { Track, Artist, Album } from '../types';

export const processTracks = (tracks: Track[]) => {
    const artists: { [name: string]: Artist } = {};
    const albums: { [name: string]: Album } = {};

    for (const track of tracks) {
        // Process Artist
        if (!artists[track.artist]) {
            artists[track.artist] = {
                name: track.artist,
                picture: track.picture, // Use first track's picture as artist pic
                tracks: [],
            };
        }
        artists[track.artist].tracks.push(track);
        // If we find a better picture (non-null), update it
        if (!artists[track.artist].picture && track.picture) {
             artists[track.artist].picture = track.picture;
        }

        // Process Album
        if (track.album && !albums[track.album]) {
            albums[track.album] = {
                name: track.album,
                artist: track.artist,
                picture: track.picture,
                tracks: [],
            };
        }
        if (track.album) {
            albums[track.album].tracks.push(track);
        }
    }

    return { artists, albums };
};
