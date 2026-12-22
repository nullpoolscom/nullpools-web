import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hexToBytes } from 'viem';
import { accountFromSeed } from '../mldsa/orders';
import { signSwap, signWithdraw, toFeedBody } from '../vault/trade';
import {
  EVENT_SELECTORS, byteArrayFelts, cancelOrderCalldata, parseByteArray, parseOrderCancelled, parseOrderSubmitted,
  selectorOf, submitOrderCalldata, type OrderBody,
} from './ledgerCodec';

const vault = '0x66BBc195e69B756B43994E7C968c65DcAe255D1a';
const account = accountFromSeed(new Uint8Array(32).fill(9));
const ctx = { account, chainId: 4663, vault } as const;

test('selector matches the well-known value for transfer', () => {
  assert.equal(selectorOf('transfer'), '0x83afd3f4caedc6eebf44246fe54e38c95e3179a5ec9ea81740eca5b482d12e');
});

test('byte arrays round-trip at every word boundary', () => {
  for (const n of [0, 1, 30, 31, 32, 61, 62, 63, 1312, 2420]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 7 + 1) & 0xff);
    const { bytes: back, next } = parseByteArray(byteArrayFelts(bytes), 0);
    assert.deepEqual(back, bytes, `length ${n}`);
    assert.equal(next, byteArrayFelts(bytes).length);
  }
});

const eventOf = (name: keyof typeof EVENT_SELECTORS, calldata: string[], keyCount: number) => ({
  keys: [EVENT_SELECTORS[name], ...calldata.slice(0, keyCount)],
  data: calldata.slice(keyCount),
});

test('a signed withdraw survives the trip through a ledger event', () => {
  const signed = signWithdraw(ctx, { token: '0x0000000000000000000000000000000000000000', amount: 5n * 10n ** 18n, to: '0x00000000000000000000000000000000000000d1' });
  const body = toFeedBody(ctx, signed) as unknown as OrderBody;
  const parsed = parseOrderSubmitted(eventOf('OrderSubmitted', submitOrderCalldata(body), 3));
  assert.equal(parsed.kind, 'withdraw');
  assert.equal(parsed.chainId, 4663);
  assert.equal(parsed.vault, vault);
  assert.equal(parsed.account, account.accountId);
  assert.equal(parsed.signature, signed.signature);
  assert.equal(parsed.publicKey, body.publicKey);
  assert.deepEqual(parsed.order, body.order);
  assert.equal(parsed.route, null);
  assert.equal(parsed.deadline, Number(signed.order.deadline));
});

test('a signed swap keeps its route intact', () => {
  const route = { target: '0x00000000000000000000000000000000000000a1' as const, data: `0x${'ab'.repeat(2000)}` as const };
  const signed = signSwap(ctx, {
    tokenIn: '0x0000000000000000000000000000000000000000', tokenOut: '0x00000000000000000000000000000000000000b2',
    amountIn: 10n ** 18n, minOut: 5n, route,
  });
  const body = toFeedBody(ctx, signed) as unknown as OrderBody;
  const calldata = submitOrderCalldata(body);
  const event = eventOf('OrderSubmitted', calldata, 3);
  assert.ok(event.data.length < 300, `event data is ${event.data.length} felts, the limit is 300`);
  const parsed = parseOrderSubmitted(event);
  assert.equal(parsed.kind, 'swap');
  assert.equal(parsed.route?.target.toLowerCase(), route.target);
  assert.equal(parsed.route?.data, route.data);
});

test('the largest allowed order still fits in one event', () => {
  const signed = signSwap(ctx, {
    tokenIn: '0x0000000000000000000000000000000000000000', tokenOut: '0x00000000000000000000000000000000000000b2',
    amountIn: 10n ** 30n, minOut: 1n, route: { target: '0x00000000000000000000000000000000000000a1', data: `0x${'cd'.repeat(2980)}` },
  });
  const body = toFeedBody(ctx, signed) as unknown as OrderBody;
  assert.ok(eventOf('OrderSubmitted', submitOrderCalldata(body), 3).data.length < 300);
});

test('routes above the limit are refused before reaching the wallet', () => {
  const signed = signSwap(ctx, {
    tokenIn: '0x0000000000000000000000000000000000000000', tokenOut: '0x00000000000000000000000000000000000000b2',
    amountIn: 10n ** 18n, minOut: 1n, route: { target: '0x00000000000000000000000000000000000000a1', data: `0x${'cd'.repeat(3100)}` },
  });
  assert.throws(() => submitOrderCalldata(toFeedBody(ctx, signed) as unknown as OrderBody), /too large/);
});

test('a cancel round-trips', () => {
  const sig = account.sign(`0x${'11'.repeat(32)}`);
  const calldata = cancelOrderCalldata({ account: account.accountId, chainId: 4663, nonce: 77n, signature: sig });
  const parsed = parseOrderCancelled(eventOf('OrderCancelled', calldata, 3));
  assert.equal(parsed.account, account.accountId);
  assert.equal(parsed.chainId, 4663);
  assert.equal(parsed.nonce, 77n);
  assert.equal(parsed.signature, sig);
  assert.equal(hexToBytes(parsed.signature).length, 2420);
});

test('a different event is not parsed as an order', () => {
  assert.throws(() => parseOrderSubmitted({ keys: [EVENT_SELECTORS.OrderCancelled, '0x1', '0x0', '0x1'], data: [] }), /not the expected event/);
});

test('RPC proxy gets positional params: named params become an array', async () => {
  const { positional } = await import('./ledgerFeed');
  assert.deepEqual(positional({}), []);
  assert.deepEqual(positional({ filter: { a: 1 } }), [{ a: 1 }]);
  assert.deepEqual(positional([1, 2]), [1, 2]);
  assert.deepEqual(positional(undefined), []);
});
