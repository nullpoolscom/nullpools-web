import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { hexToBytes } from 'viem';
import { accountFromSeed, withdrawDigest, ZERO_ADDRESS } from './orders.ts';

test('account id is stable for a seed and differs between seeds', () => {
  const a = accountFromSeed(new Uint8Array(32).fill(1));
  const b = accountFromSeed(new Uint8Array(32).fill(1));
  const c = accountFromSeed(new Uint8Array(32).fill(2));
  assert.equal(a.accountId, b.accountId);
  assert.notEqual(a.accountId, c.accountId);
});

test('signatures verify with the account public key and have the standard size', () => {
  const acct = accountFromSeed(new Uint8Array(32).fill(4));
  const digest = withdrawDigest(31337n, '0x00000000000000000000000000000000000000aa', {
    account: acct.accountId, token: ZERO_ADDRESS, amount: 1n, to: '0x00000000000000000000000000000000000000bb',
    relayerFee: 0n, relayer: ZERO_ADDRESS, nonce: 1n, deadline: 2n,
  });
  const sig = hexToBytes(acct.sign(digest));
  assert.equal(sig.length, 2420);
  assert.equal(ml_dsa44.verify(sig, hexToBytes(digest), acct.publicKey), true);
});

test('a different chain id changes the digest (no cross-chain replay)', () => {
  const o = { account: `0x${'11'.repeat(32)}` as const, token: ZERO_ADDRESS, amount: 5n, to: ZERO_ADDRESS, relayerFee: 0n, relayer: ZERO_ADDRESS, nonce: 1n, deadline: 9n };
  const v = '0x00000000000000000000000000000000000000aa';
  assert.notEqual(withdrawDigest(1n, v, o), withdrawDigest(8453n, v, o));
});
