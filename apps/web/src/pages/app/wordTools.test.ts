import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedToWords } from '../../lib/vault/seedVault';
import { deadEnd, decoys, emptyWords, joinWords, shuffled, suggest, tokenize } from './wordTools';

const phrase = seedToWords(new Uint8Array(32).fill(7)).split(' ');

test('joinWords accepts 24 valid words and rejects anything else', () => {
  assert.equal(phrase.length, 24);
  assert.equal(joinWords(phrase), phrase.join(' '));
  assert.equal(joinWords(emptyWords()), '');
  assert.equal(joinWords([...phrase.slice(0, 23), 'notaword']), '');
  assert.equal(joinWords(phrase.slice(0, 23)), '');
});

test('tokenize splits on spaces, commas and newlines and lowercases', () => {
  assert.deepEqual(tokenize('  Abandon, ABILITY\nable;  '), ['abandon', 'ability', 'able']);
  assert.deepEqual(tokenize('   '), []);
});

test('deadEnd flags entries that can never become a word', () => {
  assert.equal(deadEnd(''), false);
  assert.equal(deadEnd('aban'), false);
  assert.equal(deadEnd('abandon'), false);
  assert.equal(deadEnd('qzx'), true);
});

test('suggest lists list words that start with the typed letters', () => {
  const s = suggest('aban');
  assert.ok(s.length > 0 && s.length <= 6);
  assert.ok(s.every((w) => w.startsWith('aban')));
  assert.deepEqual(suggest('a'), []);
  assert.deepEqual(suggest('abandon'), []);
});

test('decoys are distinct and never one of the excluded words', () => {
  const exclude = new Set(phrase);
  for (let i = 0; i < 50; i += 1) {
    const d = decoys(8, exclude);
    assert.equal(new Set(d).size, 8);
    assert.equal(d.some((w) => exclude.has(w)), false);
  }
});

test('shuffled keeps every item and leaves the input alone', () => {
  const xs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
  const out = shuffled(xs);
  assert.deepEqual([...out].sort(), [...xs].sort());
  assert.deepEqual(xs, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
});
