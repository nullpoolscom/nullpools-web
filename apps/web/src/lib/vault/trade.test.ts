import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { hexToBytes } from 'viem';
import { accountFromSeed, swapDigest, withdrawDigest } from '../mldsa/orders';
import { requestSwapQuote } from './api';
import { relayerFeeFor, signCancel, signSwap, signWithdraw, toFeedBody } from './trade';

const seed = new Uint8Array(32).fill(5);
const account = accountFromSeed(seed);
const vault = '0x00000000000000000000000000000000000000aa' as const;
const ctx = { account, chainId: 8453, vault, now: () => 1_800_000_000_000, nonce: 7n };
const ZERO = '0x0000000000000000000000000000000000000000' as const;
const TOKEN = '0x00000000000000000000000000000000000000bb' as const;

test('relayer fee is 0.25% rounded up and capped at 1%', () => {
  assert.equal(relayerFeeFor(1_000_000n), 2_500n);
  assert.equal(relayerFeeFor(1n), 1n);
  assert.equal(relayerFeeFor(1_000_000n, 100n), 10_000n);
  assert.throws(() => relayerFeeFor(1_000_000n, 101n), /exceed 1%/);
  assert.throws(() => relayerFeeFor(0n), /greater than zero/);
});

test('signed withdraw verifies under the account key and matches the digest', () => {
  const s = signWithdraw(ctx, { token: ZERO, amount: 5_000_000n, to: TOKEN });
  assert.equal(s.digest, withdrawDigest(8453n, vault, s.order));
  assert.equal(s.order.deadline, 1_800_003_600n);
  assert.ok(ml_dsa44.verify(hexToBytes(s.signature), hexToBytes(s.digest), account.publicKey));
  const body = toFeedBody(ctx, s) as { order: Record<string, unknown>; publicKey: string };
  assert.equal(body.order.amount, '5000000');
  assert.equal(body.publicKey.length, 2 + 1312 * 2);
});

test('signed swap binds the route and requires a minimum output', () => {
  const route = { target: TOKEN, data: '0x1234' as const };
  const s = signSwap(ctx, { tokenIn: ZERO, tokenOut: TOKEN, amountIn: 10n ** 18n, minOut: 5n, route });
  assert.equal(s.digest, swapDigest(8453n, vault, s.order));
  assert.ok(ml_dsa44.verify(hexToBytes(s.signature), hexToBytes(s.digest), account.publicKey));
  assert.throws(() => signSwap(ctx, { tokenIn: ZERO, tokenOut: TOKEN, amountIn: 1n, minOut: 0n, route }), /minimum output/);
  assert.equal((toFeedBody(ctx, s) as { route: unknown }).route, route);
});

test('cancel signature verifies', () => {
  const c = signCancel(ctx, 7n);
  assert.ok(ml_dsa44.verify(hexToBytes(c.signature), hexToBytes(c.digest), account.publicKey));
});

function fakeQuote(over: Record<string, unknown> = {}, txOver: Record<string, unknown> = {}) {
  return (async () => ({
    ok: true,
    json: async () => ({
      chainId: 8453, sellToken: '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', buyToken: TOKEN, sellAmount: '1000', buyAmount: '2000',
      transaction: { to: '0x00000000000000000000000000000000000000dd', data: '0xabcd', value: '1000', ...txOver }, ...over,
    }),
  })) as unknown as typeof fetch;
}
const qp = { chainId: 8453, tokenIn: ZERO, tokenOut: TOKEN, amountIn: 1000n, executor: '0x00000000000000000000000000000000000000ee' as const, slippageBps: 100 };

test('quote: minOut applies slippage and native value must equal amountIn', async () => {
  const q = await requestSwapQuote(qp, fakeQuote());
  assert.equal(q.amountOut, 2000n);
  assert.equal(q.minOut, 1980n);
  await assert.rejects(() => requestSwapQuote(qp, fakeQuote({}, { value: '5' })), /does not match/);
});

test('quote: wrong chain, amount or token is rejected', async () => {
  await assert.rejects(() => requestSwapQuote(qp, fakeQuote({ chainId: 1 })), /does not match/);
  await assert.rejects(() => requestSwapQuote(qp, fakeQuote({ sellAmount: '999' })), /does not match/);
  await assert.rejects(() => requestSwapQuote(qp, fakeQuote({ buyToken: ZERO })), /does not match/);
});
