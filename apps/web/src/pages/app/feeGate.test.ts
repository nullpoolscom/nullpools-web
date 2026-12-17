import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Address } from 'viem';
import { feeFor, relayGate, type FeeQuote } from './feeQuote';

const TOKEN = '0x00000000000000000000000000000000000000aa' as Address;
const quote = (min: bigint | null): FeeQuote => ({ feeOf: () => 7n, isFlat: () => false, minAmount: () => min });

test('executing it yourself signs no fee and has no minimum', () => {
  assert.equal(feeFor(quote(1000n), 'self')(TOKEN, 5n), 0n);
  assert.equal(feeFor(quote(1000n), 'feed')(TOKEN, 5n), 7n);
  assert.deepEqual(relayGate(quote(1000n), 'self', TOKEN, 6, 'USDC', 1n), { minText: null, symbol: 'USDC', tooSmall: false });
});

test('a relayer order below the minimum is too small, at or above it is fine', () => {
  assert.equal(relayGate(quote(1_234_567n), 'feed', TOKEN, 6, 'USDC', 1_234_566n).tooSmall, true);
  assert.equal(relayGate(quote(1_234_567n), 'feed', TOKEN, 6, 'USDC', 1_234_567n).tooSmall, false);
  assert.equal(relayGate(quote(1_234_567n), 'feed', TOKEN, 6, 'USDC', null).tooSmall, false);
});

test('the shown minimum is rounded up, so typing it always passes', () => {
  const g = relayGate(quote(1_000_000_000_000_001n), 'feed', TOKEN, 18, 'ETH', null);
  assert.equal(g.minText, '0.001001');
  assert.equal(relayGate(quote(null), 'feed', TOKEN, 18, 'ETH', 1n).minText, null);
});
