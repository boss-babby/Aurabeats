import React from 'react';
import { motion } from 'framer-motion';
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
        className="group flex items-center rounded-full text-sm font-semibold border"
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
            className="p-1.5 text-white/40 hover:text-white hover:bg-red-500/50 rounded-full transition-colors"
            title={`Remove tag: ${tag.value}`}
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
            <h3 className="font-bold text-sm text-[var(--c-text-secondary)] uppercase tracking-wider mb-2">{title}</h3>
            <div className="flex flex-wrap gap-2">
                {tagArray.map(tag => (
                    <TagPill key={tag.value} tag={tag} trackId={trackId} onRemove={onRemoveTag} />
                ))}
            </div>
        </section>
    );
};

export const TagManager: React.FC<TagManagerProps> = ({ track, onRemoveTag }) => {
    
    let parsedTags: StructuredAiTags | null = null;
    try {
        if (track.ai_tags) {
            parsedTags = JSON.parse(track.ai_tags);
        }
    } catch (e) {
        console.error("Failed to parse AI tags:", e);
    }
    
    return (
        <div className="flex flex-col h-full">
            <h2 className="text-xl font-bold text-[var(--c-text-primary)] mb-4 flex-shrink-0" style={{ textShadow: 'var(--c-primary-glow)' }}>AI-Generated Tags</h2>
            
            <div className="flex-1 overflow-y-auto pr-2">
                {parsedTags ? (
                    <div>
                        <TagSection title="Genre" tags={parsedTags.genre} trackId={track.id} onRemoveTag={onRemoveTag} />
                        <TagSection title="Sub-Genre" tags={parsedTags.subGenre} trackId={track.id} onRemoveTag={onRemoveTag} />
                        <TagSection title="Moods" tags={parsedTags.moods} trackId={track.id} onRemoveTag={onRemoveTag} />
                        <TagSection title="Vocal Style" tags={parsedTags.vocalStyle} trackId={track.id} onRemoveTag={onRemoveTag} />
                        <TagSection title="Instruments" tags={parsedTags.instruments} trackId={track.id} onRemoveTag={onRemoveTag} />
                        <TagSection title="Era" tags={parsedTags.era} trackId={track.id} onRemoveTag={onRemoveTag} />
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full text-[var(--c-text-secondary)]">
                        <BrainCircuit size={48} className="mb-4" />
                        <p>No AI tags found for this track.</p>
                        <p className="text-xs mt-1">Tags are generated automatically in the background.</p>
                    </div>
                )}
            </div>
            
            <div className="flex-shrink-0 pt-4 mt-4 border-t border-[var(--c-glass-border)] text-center">
                <p className="text-xs text-[var(--c-text-secondary)]">
                    Tags are sorted by AI confidence score. Removing a tag helps improve future recommendations.
                </p>
            </div>
        </div>
    );
};