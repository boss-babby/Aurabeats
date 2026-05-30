import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Track, StructuredAiTags, ScoredValue } from '../types';
import { BrainCircuit, X } from 'lucide-react';

interface TagManagerProps {
    track: Track;
    onRemoveTag: (songId: string, tag: string) => void;
}

const getTagColor = (score: number) => {
    const highConfidence = 'var(--c-primary)';
    const midConfidence = 'rgba(from var(--c-primary) r g b / 0.7)';
    const lowConfidence = 'rgba(from var(--c-primary) r g b / 0.4)';
    if (score >= 0.85) return highConfidence;
    if (score >= 0.6) return midConfidence;
    return lowConfidence;
};

const TagPill: React.FC<{
    tag: ScoredValue;
    trackId: string;
    onRemove: (songId: string, tag: string) => void;
}> = ({ tag, trackId, onRemove }) => (
    <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.8 }}
        className="group flex items-center rounded-full text-sm font-semibold border transition-all hover:brightness-110"
        style={{
            borderColor: getTagColor(tag.score),
            backgroundColor: 'rgba(from var(--c-primary) r g b / 0.1)',
        }}
    >
        <span className="pl-3 pr-2" style={{ color: getTagColor(tag.score) }}>
            {tag.value}
        </span>
        <button 
            onClick={() => onRemove(trackId, tag.value)}
            className="p-1.5 text-white/40 hover:text-white hover:bg-red-500/50 rounded-full transition-colors cursor-pointer"
            title={`Delete tag: ${tag.value}`}
        >
            <X size={14} />
        </button>
    </motion.div>
);

const TagSection: React.FC<{
    title: string;
    tags: ScoredValue[] | ScoredValue | undefined;
    trackId: string;
    onRemoveTag: (songId: string, tag: string) => void;
}> = ({ title, tags, trackId, onRemoveTag }) => {
    if (!tags || (Array.isArray(tags) && tags.length === 0)) {
        return null;
    }

    const tagArray = Array.isArray(tags) ? tags : [tags];

    return (
        <section className="mb-5">
            <h3 className="font-bold text-xs text-[var(--c-text-secondary)] uppercase tracking-wider mb-2">{title}</h3>
            <div className="flex flex-wrap gap-2">
                <AnimatePresence>
                    {tagArray.map(tag => (
                        <TagPill key={tag.value} tag={tag} trackId={trackId} onRemove={onRemoveTag} />
                    ))}
                </AnimatePresence>
            </div>
        </section>
    );
};

export const TagManager: React.FC<TagManagerProps> = ({ track, onRemoveTag }) => {
    // Read user's privately hidden tags list from localStorage
    const [hiddenTagsList, setHiddenTagsList] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem('userHiddenTags');
            if (saved) {
                const parsed = JSON.parse(saved);
                return parsed[track.id] || [];
            }
        } catch (e) {
            console.error("Error reading localStorage hidden tags:", e);
        }
        return [];
    });

    // Update state when active track changes
    useEffect(() => {
        try {
            const saved = localStorage.getItem('userHiddenTags');
            if (saved) {
                const parsed = JSON.parse(saved);
                setHiddenTagsList(parsed[track.id] || []);
            } else {
                setHiddenTagsList([]);
            }
        } catch (e) {
            setHiddenTagsList([]);
        }
    }, [track.id]);

    const handlePrivateRemove = (songId: string, tagValue: string) => {
        // 1. Write tag to user's local hidden map inside localStorage
        try {
            const saved = localStorage.getItem('userHiddenTags') || '{}';
            const parsed = JSON.parse(saved);
            const songHidden = parsed[songId] || [];
            if (!songHidden.includes(tagValue)) {
                parsed[songId] = [...songHidden, tagValue];
                localStorage.setItem('userHiddenTags', JSON.stringify(parsed));
            }
        } catch (e) {
            console.error("Error updating hidden tags in localStorage:", e);
        }

        // 2. Animate and remove visually for the current user instantly
        setHiddenTagsList(prev => [...prev, tagValue]);

        // 3. Log the feedback in the shared database suggestion system
        onRemoveTag(songId, tagValue);
    };

    // Filter parsed tags based on user's private hidden list
    const parsedTags = useMemo(() => {
        try {
            if (!track.ai_tags) return null;
            const parsed: StructuredAiTags = JSON.parse(track.ai_tags);

            if (hiddenTagsList.length === 0) return parsed;

            const filterTag = (tagVal: ScoredValue | undefined) => {
                if (!tagVal) return undefined;
                return hiddenTagsList.includes(tagVal.value) ? undefined : tagVal;
            };

            // Deep clone tags and remove hidden elements
            const cloned: StructuredAiTags = JSON.parse(JSON.stringify(parsed));
            cloned.genre = filterTag(cloned.genre);
            cloned.subGenre = filterTag(cloned.subGenre);
            cloned.vocalStyle = filterTag(cloned.vocalStyle);
            cloned.era = filterTag(cloned.era);

            if (cloned.moods) {
                cloned.moods = cloned.moods.filter(t => !hiddenTagsList.includes(t.value));
            }
            if (cloned.instruments) {
                cloned.instruments = cloned.instruments.filter(t => !hiddenTagsList.includes(t.value));
            }

            return cloned;
        } catch (e) {
            console.error("Failed to parse AI tags:", e);
            return null;
        }
    }, [track.ai_tags, hiddenTagsList]);

    // Check if there are any remaining visible tags
    const hasVisibleTags = useMemo(() => {
        if (!parsedTags) return false;
        return !!(
            parsedTags.genre || 
            parsedTags.subGenre || 
            (parsedTags.moods && parsedTags.moods.length > 0) || 
            parsedTags.vocalStyle || 
            (parsedTags.instruments && parsedTags.instruments.length > 0) || 
            parsedTags.era
        );
    }, [parsedTags]);

    return (
        <div className="flex flex-col h-full select-none">
            <h2 className="text-xl font-bold text-[var(--c-text-primary)] mb-4 flex-shrink-0" style={{ textShadow: 'var(--c-primary-glow)' }}>
                AI-Generated Tags
            </h2>
            
            <div className="flex-1 overflow-y-auto pr-2 scrollbar-none">
                {hasVisibleTags && parsedTags ? (
                    <div className="space-y-5 py-2">
                        <TagSection title="Genre" tags={parsedTags.genre} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                        <TagSection title="Sub-Genre" tags={parsedTags.subGenre} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                        <TagSection title="Moods" tags={parsedTags.moods} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                        <TagSection title="Vocal Style" tags={parsedTags.vocalStyle} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                        <TagSection title="Instruments" tags={parsedTags.instruments} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                        <TagSection title="Era" tags={parsedTags.era} trackId={track.id} onRemoveTag={handlePrivateRemove} />
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-[var(--c-text-secondary)]">
                        <BrainCircuit size={48} className="mb-4 text-white/20 animate-pulse" />
                        <p className="font-semibold text-center">No AI tags loaded for this track.</p>
                        <p className="text-xs mt-1 text-center opacity-70">
                            Tags hidden by your preferences are logged for analysis.
                        </p>
                    </div>
                )}
            </div>
            
            <div className="flex-shrink-0 pt-4 mt-4 border-t border-[var(--c-glass-border)] text-center">
                <p className="text-[10px] text-[var(--c-text-secondary)] leading-relaxed">
                    Tags are sorted by AI confidence. Deleting a tag hides it for you and submits a suggestion to help improve the global recommendation engine.
                </p>
            </div>
        </div>
    );
};
