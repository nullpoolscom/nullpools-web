import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAddress } from 'viem';
import registry from '../chains.json';
import { accountFromSeed } from '../mldsa/orders';
import { DEFAULT_STABLE, defaultStableFor } from './defaultTokens';
import { signPoolSwap, signSwap } from './trade';

test('every default stablecoin is a checksummed address on a chain we list', () => {
  const ids = new Set((registry as { chainId: number }[]).map((c) => c.chainId));
  for (const [id, s] of Object.entries(DEFAULT_STABLE)) {
    assert.ok(ids.has(Number(id)), `chain ${id} is not in chains.json`);
    assert.equal(getAddress(s.address), s.address, `chain ${id}: ${s.address} is not checksummed`);
    assert.ok(s.symbol.length > 0);
  }
});

test('Robinhood Chain starts with USDG and unknown chains have no default', () => {
  assert.equal(defaultStableFor(4663)?.symbol, 'USDG');
  assert.equal(defaultStableFor(4663)?.address, '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168');
  assert.equal(defaultStableFor(1)?.symbol, 'USDC');
  assert.equal(defaultStableFor(56)?.symbol, 'USDT');
  assert.equal(defaultStableFor(99901)?.symbol, 'KNTQ');
  assert.equal(defaultStableFor(33139)?.symbol, 'USDC.e');
  assert.equal(defaultStableFor(80094)?.symbol, 'USDC.e');
  assert.equal(defaultStableFor(169)?.symbol, 'USDC');
  assert.equal(defaultStableFor(747474)?.symbol, 'vbUSDC');
  assert.equal(defaultStableFor(1868)?.symbol, 'USDC.e');
  assert.equal(defaultStableFor(999999), undefined);
});

test('a token cannot be swapped for itself', () => {
  const account = accountFromSeed(new Uint8Array(32).fill(5));
  const ctx = { account, chainId: 8453, vault: '0x00000000000000000000000000000000000000aa' as const, now: () => 1_800_000_000_000, nonce: 1n };
  const t = '0x00000000000000000000000000000000000000bb' as const;
  assert.throws(() => signPoolSwap(ctx, { tokenIn: t, tokenOut: t, amountIn: 1_000_000n, minOut: 1n }), /two different tokens/);
  assert.throws(() => signSwap(ctx, { tokenIn: t, tokenOut: t.toUpperCase().replace('0X', '0x') as typeof t, amountIn: 1_000_000n, minOut: 1n, route: { target: t, data: '0x' } }), /two different tokens/);
});
