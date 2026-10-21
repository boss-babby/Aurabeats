import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseTags, isTagOverridden, scoreBySearchTags, scoreRelatedTracks,
    buildTasteProfile, scoreByTasteProfile,
} from '../lib/recommend.js';

const tags = (overrides = {}) => JSON.stringify({
    genre: { value: 'Pop', score: 0.9 },
    subGenre: { value: 'Synthpop', score: 0.7 },
    moods: [{ value: 'uplifting', score: 0.8 }],
    instruments: [{ value: 'synthesizer', score: 0.6 }],
    vocalStyle: { value: 'falsetto', score: 0.5 },
    era: { value: '1980s', score: 0.4 },
    ...overrides,
});

const track = (id, extra = {}) => ({
    id, title: `Title ${id}`, artist: 'Artist A', album: 'Album X', ai_tags: tags(), ...extra,
});

test('parseTags handles text, object and garbage', () => {
    assert.equal(parseTags('{"a":1}').a, 1);
    assert.equal(parseTags({ a: 1 }).a, 1);
    assert.equal(parseTags(null), null);
    assert.equal(parseTags('not json'), null);
});

test('isTagOverridden normalizes case', () => {
    const overrides = new Map([['s1', new Set(['pop'])]]);
    assert.equal(isTagOverridden(overrides, 's1', 'Pop'), true);
    assert.equal(isTagOverridden(overrides, 's2', 'Pop'), false);
    assert.equal(isTagOverridden(new Map(), 's1', 'Pop'), false);
});

test('search tags score songs and drop zero-score results', () => {
    const rows = [
        track('a'),
        track('b', {
            ai_tags: tags({
                genre: { value: 'Jazz', score: 0.9 },
                instruments: [{ value: 'saxophone', score: 0.9 }],
                moods: [{ value: 'mellow', score: 0.9 }],
            }),
        }),
    ];
    const result = scoreBySearchTags(rows, new Set(['pop', 'synthesizer']));
    assert.equal(result.length, 1);
    assert.equal(result[0].id, 'a');
    assert.ok(result[0].score > 1.4);
});

test('search ignores songs without tags', () => {
    const rows = [track('a', { ai_tags: null }), track('b', { ai_tags: 'bad json' })];
    assert.deepEqual(scoreBySearchTags(rows, new Set(['pop'])), []);
});

test('related tracks favour same artist and same genre', () => {
    const rows = [
        track('src'),
        track('sameArtist', { artist: 'Artist A' }),
        track('other', { artist: 'Artist B', ai_tags: tags({ genre: { value: 'Rock', score: 0.9 } }) }),
    ];
    const result = scoreRelatedTracks(rows, 'src', 10);
    assert.equal(result[0].id, 'sameArtist');
    assert.ok(!result.some(r => r.id === 'src'));
});

test('related tracks returns [] for unknown or untagged source', () => {
    const rows = [track('a')];
    assert.deepEqual(scoreRelatedTracks(rows, 'missing'), []);
    assert.deepEqual(scoreRelatedTracks([track('a', { ai_tags: null })], 'a'), []);
});

test('taste profile aggregates weighted tags and skips overrides', () => {
    const rows = [track('h1'), track('h2')];
    const overrides = new Map([['h2', new Set(['pop'])]]);
    const profile = buildTasteProfile(rows, overrides);
    assert.equal(profile.artists['Artist A'], 2);
    assert.equal(profile.genres['Pop'], 0.9);       // h2's genre was overridden
    assert.equal(profile.moods['uplifting'], 1.6);  // moods are never overridden here
});

test('taste profile scoring excludes history and ranks by affinity', () => {
    const rows = [
        track('h1'),
        track('liked', { artist: 'Artist A' }),
        track('meh', { artist: 'Artist Z', ai_tags: tags({ genre: { value: 'Polka', score: 0.5 } }) }),
    ];
    const result = scoreByTasteProfile(rows, ['h1'], new Map(), 10);
    assert.ok(result.length >= 1);
    assert.equal(result[0].id, 'liked');
    assert.ok(!result.some(r => r.id === 'h1'));
});

test('taste profile limits to requested count', () => {
    const rows = [track('h1'), ...Array.from({ length: 30 }, (_, i) => track(`x${i}`))];
    assert.equal(scoreByTasteProfile(rows, ['h1'], new Map(), 16).length, 16);
});
