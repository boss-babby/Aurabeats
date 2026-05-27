import { Track } from '../types';

declare const jsmediatags: any;

const pictureToString = (picture: any): string | null => {
  if (!picture) return null;
  const { data, format } = picture;
  let base64String = "";
  for (let i = 0; i < data.length; i++) {
    base64String += String.fromCharCode(data[i]);
  }
  return `data:${format};base64,${window.btoa(base64String)}`;
};

export const parseMediaFile = (file: File): Promise<Track> => {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    jsmediatags.read(file, {
      onSuccess: (tag: any) => {
        const tags = tag.tags;
        resolve({
          id: src, // Use the unique blob URL as the ID for local files
          title: tags.title || file.name.replace(/\.[^/.]+$/, ""),
          artist: tags.artist || 'Unknown Artist',
          album: tags.album || 'Unknown Album',
          picture: pictureToString(tags.picture),
          src: src,
          lyrics: tags.lyrics?.lyrics || tags.comment?.text || null,
        });
      },
      onError: () => {
        resolve({
          id: src,
          title: file.name.replace(/\.[^/.]+$/, ""),
          artist: 'Unknown Artist',
          album: 'Unknown Album',
          picture: null,
          src: src,
          lyrics: null,
        });
      },
    });
  });
};