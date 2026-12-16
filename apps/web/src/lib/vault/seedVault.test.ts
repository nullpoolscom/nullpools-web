import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSeed, sealSeed, seedToWords, wordsToSeed } from './seedVault';

const seed = new Uint8Array(32).map((_, i) => i * 7 + 1);

test('24 words round trip to the same seed', () => {
  const words = seedToWords(seed);
  assert.equal(words.split(' ').length, 24);
  assert.deepEqual(wordsToSeed(`  ${words.toUpperCase()}  `), seed);
});

test('invalid or short phrases are rejected', () => {
  assert.throws(() => wordsToSeed('abandon abandon abandon'), /valid recovery phrase/);
  assert.throws(() => wordsToSeed(seedToWords(seed).replace(/^\w+/, 'zzzzzz')), /valid recovery phrase/);
});

test('sealed seed opens only with the right passphrase', async () => {
  const sealed = await sealSeed(seed, 'correct horse battery', 1000);
  assert.deepEqual(await openSeed(sealed, 'correct horse battery'), seed);
  await assert.rejects(() => openSeed(sealed, 'wrong passphrase'), /Wrong passphrase/);
  assert.ok(!JSON.stringify(sealed).includes(Buffer.from(seed).toString('base64')));
});

test('short passphrases are refused', async () => {
  await assert.rejects(() => sealSeed(seed, 'short', 1000), /at least 8/);
});
