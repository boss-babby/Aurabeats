import test from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates, dedupeScore, DURATION_TOLERANCE_SEC } from '../lib/dedupe.js';

const song = (id, title, artist, duration, extra = {}) => ({ id, title, artist, duration, ...extra });

test('dedupeScore ranks ai_tags > lyrics > picture', () => {
    assert.equal(dedupeScore({}), 0);
    assert.equal(dedupeScore({ picture: 'data:x' }), 10);
    assert.equal(dedupeScore({ picture: 'data:x', lyrics: 'la la' }), 110);
    assert.equal(dedupeScore({ picture: 'data:x', lyrics: 'la la', ai_tags: '{}' }), 1110);
});

test('unique library produces no deletions', () => {
    const { toDelete, totalUnique } = findDuplicates([
        song('a', 'Song A', 'Artist', 200),
        song('b', 'Song B', 'Artist', 200),
    ]);
    assert.equal(toDelete.length, 0);
    assert.equal(totalUnique, 2);
});

test('same title/artist within duration tolerance is a duplicate', () => {
    const { toDelete } = findDuplicates([
        song('a', 'Apna Bana Le', 'Arijit Singh', 200, { lyrics: 'x' }),
        song('b', 'apna bana le', 'arijit singh', 202),
    ]);
    assert.equal(toDelete.length, 1);
    assert.equal(toDelete[0].survivor.id, 'a'); // richer metadata kept
    assert.equal(toDelete[0].duplicate.id, 'b');
});

test('same title/artist outside tolerance is NOT a duplicate (different version)', () => {
    const { toDelete } = findDuplicates([
        song('a', 'Sapphire', 'Ed Sheeran', 180),
        song('b', 'Sapphire', 'Ed Sheeran', 240),
    ]);
    assert.equal(toDelete.length, 0);
});

test('three-way duplicate keeps exactly one, deletes two', () => {
    const { toDelete, totalUnique } = findDuplicates([
        song('a', 'Sapphire', 'Ed Sheeran', 180),
        song('b', 'Sapphire', 'Ed Sheeran', 181, { picture: 'p' }),
        song('c', 'Sapphire', 'Ed Sheeran', 179, { ai_tags: '{}' }),
    ]);
    assert.equal(toDelete.length, 2);
    assert.equal(totalUnique, 1);
    assert.equal(toDelete[0].survivor.id, 'c');
});

test('missing duration does not crash and does not falsely merge', () => {
    const { toDelete } = findDuplicates([
        song('a', 'X', 'Y', null),
        song('b', 'X', 'Z', undefined),
    ]);
    assert.equal(toDelete.length, 0);
});

test('tolerance boundary is inclusive at ±3s', () => {
    assert.equal(DURATION_TOLERANCE_SEC, 3);
    const atLimit = findDuplicates([song('a', 'T', 'A', 100), song('b', 'T', 'A', 103)]);
    assert.equal(atLimit.toDelete.length, 1);
    const pastLimit = findDuplicates([song('a', 'T', 'A', 100), song('b', 'T', 'A', 104)]);
    assert.equal(pastLimit.toDelete.length, 0);
});

test('tie on score keeps the first seen entry', () => {
    const { toDelete } = findDuplicates([
        song('first', 'T', 'A', 100),
        song('second', 'T', 'A', 100),
    ]);
    assert.equal(toDelete[0].survivor.id, 'first');
    assert.equal(toDelete[0].duplicate.id, 'second');
});
