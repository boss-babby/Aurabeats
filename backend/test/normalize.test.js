import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTitleForSearch, normalizeKey, isUnknown } from '../lib/normalize.js';

test('strips official video/audio qualifiers', () => {
    assert.equal(normalizeTitleForSearch('Song Name (Official Video)'), 'Song Name');
    assert.equal(normalizeTitleForSearch('Song Name [Official Audio]'), 'Song Name');
    assert.equal(normalizeTitleForSearch('Song Name (Lyric Video)'), 'Song Name');
    assert.equal(normalizeTitleForSearch('Song Name (4K)'), 'Song Name');
});

test('keeps legitimate title parentheses', () => {
    assert.equal(normalizeTitleForSearch('Song Name (Remastered 2011)'), 'Song Name (Remastered 2011)');
    assert.equal(normalizeTitleForSearch('Song Name (feat. Someone)'), 'Song Name (feat. Someone)');
});

test('collapses whitespace and tolerates junk input', () => {
    assert.equal(normalizeTitleForSearch('  A   B  '), 'A B');
    assert.equal(normalizeTitleForSearch(''), '');
    assert.equal(normalizeTitleForSearch(null), null);
    assert.equal(normalizeTitleForSearch(undefined), undefined);
});

test('does not damage titles containing the word video legitimately', () => {
    assert.equal(normalizeTitleForSearch('Video Games'), 'Video Games');
    assert.equal(normalizeTitleForSearch('Radioactive'), 'Radioactive');
});

test('normalizeKey / isUnknown helpers', () => {
    assert.equal(normalizeKey('  Pop  '), 'pop');
    assert.equal(isUnknown('Unknown Artist'), true);
    assert.equal(isUnknown('unknown album'), true);
    assert.equal(isUnknown('Arijit Singh'), false);
    assert.equal(isUnknown(null), false);
});
