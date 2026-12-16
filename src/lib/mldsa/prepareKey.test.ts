import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { bytesToHex } from 'viem';
import { BLOB_SIZE, looksDegenerate, prepareKeyBlob } from './prepareKey.ts';

// The vendored Python reference lives in the monorepo at evm/third_party; skip when absent.
const reference = resolve(import.meta.dirname, '../../../../../../evm/third_party/fireblocks-ml-dsa-verifier/prepare/prepare.py');

test('blob has the documented size and starts with 0x00', () => {
  const { publicKey } = ml_dsa44.keygen(new Uint8Array(32).fill(1));
  const blob = prepareKeyBlob(publicKey);
  assert.equal(blob.length, BLOB_SIZE);
  assert.equal(blob[0], 0);
});

test('blob matches prepare.py byte for byte', { skip: !existsSync(reference) }, () => {
  for (const fill of [1, 9, 200]) {
    const { publicKey } = ml_dsa44.keygen(new Uint8Array(32).fill(fill));
    const py = spawnSync('python3', ['-I', reference], { input: bytesToHex(publicKey).slice(2), encoding: 'utf8' });
    assert.equal(py.status, 0, py.stderr);
    assert.equal(bytesToHex(prepareKeyBlob(publicKey)).slice(2), py.stdout.trim());
  }
});

test('genuine keys are not flagged as degenerate; an all-zero t1 is', () => {
  const { publicKey } = ml_dsa44.keygen(new Uint8Array(32).fill(3));
  assert.equal(looksDegenerate(publicKey), false);
  const bad = new Uint8Array(1312);
  bad.set(publicKey.slice(0, 32));
  assert.equal(looksDegenerate(bad), true);
});

test('wrong sized key is rejected', () => {
  assert.throws(() => prepareKeyBlob(new Uint8Array(10)));
});
