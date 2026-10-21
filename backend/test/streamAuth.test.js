import test from 'node:test';
import assert from 'node:assert/strict';
import { signStreamToken, verifyStreamToken } from '../streamAuth.js';

process.env.STREAM_SIGNING_SECRET = 'unit-test-secret';

test('round-trips a valid token', () => {
    const token = signStreamToken('AgACAgUAAxkBAAI123', 60);
    assert.equal(verifyStreamToken(token), 'AgACAgUAAxkBAAI123');
});

test('rejects tampered file id', () => {
    const token = signStreamToken('fileA', 60);
    const tampered = token.replace('fileA', 'fileB');
    assert.equal(verifyStreamToken(tampered), null);
});

test('rejects expired token', () => {
    const token = signStreamToken('fileA', -10);
    assert.equal(verifyStreamToken(token), null);
});

test('rejects malformed tokens', () => {
    assert.equal(verifyStreamToken(''), null);
    assert.equal(verifyStreamToken('abc'), null);
    assert.equal(verifyStreamToken('a.b'), null);
    assert.equal(verifyStreamToken(null), null);
});

test('handles file ids containing dots', () => {
    const token = signStreamToken('a.b.c', 60);
    assert.equal(verifyStreamToken(token), 'a.b.c');
});
