import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchingAmount, summarizeTokenPairs, toInputString } from './dexscreener';

const T = '0x00000000000000000000000000000000000000aa';
const W = '0x00000000000000000000000000000000000000bb';

test('uses the most liquid pair that clears the minimum, and reads the logo from the base side', () => {
  const r = summarizeTokenPairs([
    { baseToken: { address: T }, quoteToken: { address: W }, priceUsd: '9', liquidity: { usd: 900 }, info: { imageUrl: 'https://img/thin.png' } },
    { baseToken: { address: T }, quoteToken: { address: W }, priceUsd: '2', liquidity: { usd: 50_000 }, info: { imageUrl: 'https://img/main.png' } },
    { baseToken: { address: T }, quoteToken: { address: W }, priceUsd: '3', liquidity: { usd: 8_000 }, info: null },
  ], T);
  assert.equal(r.priceUsd, 2);
  assert.equal(r.liquidityUsd, 50_000);
  assert.equal(r.imageUrl, 'https://img/main.png');
});

test('no price from thin pairs, but the logo is still returned', () => {
  const r = summarizeTokenPairs([{ baseToken: { address: T }, quoteToken: { address: W }, priceUsd: '5', liquidity: { usd: 4_999 }, info: { imageUrl: 'https://img/a.png' } }], T);
  assert.equal(r.priceUsd, null);
  assert.equal(r.liquidityUsd, 4_999);
  assert.equal(r.imageUrl, 'https://img/a.png');
});

test('prices the token from the quote side of a pair', () => {
  // 1 base = 0.5 quote and the base is worth 10 USD, so one quote is worth 20 USD
  const r = summarizeTokenPairs([{ baseToken: { address: W }, quoteToken: { address: T }, priceUsd: '10', priceNative: '0.5', liquidity: { usd: 20_000 }, info: { imageUrl: 'https://img/base-logo.png' } }], T);
  assert.equal(r.priceUsd, 20);
  assert.equal(r.imageUrl, null); // the pair's image belongs to the base token, not to this one
});

test('ignores pairs that do not hold the token and non-https images', () => {
  const r = summarizeTokenPairs([
    { baseToken: { address: W }, quoteToken: { address: W }, priceUsd: '1', liquidity: { usd: 99_999 } },
    { baseToken: { address: T }, quoteToken: { address: W }, priceUsd: '1', liquidity: { usd: 10_000 }, info: { imageUrl: 'http://img/x.png' } },
  ], T);
  assert.equal(r.priceUsd, 1);
  assert.equal(r.imageUrl, null);
});

test('matching amount keeps equal USD value and refuses missing prices', () => {
  assert.equal(matchingAmount(0.2, 2500, 0.005), 100_000);
  assert.equal(matchingAmount(0.2, null, 0.005), null);
  assert.equal(matchingAmount(0, 2500, 0.005), null);
});

test('input strings have no exponent, no trailing zeros and respect decimals', () => {
  assert.equal(toInputString(100_000, 18), '100000');
  assert.equal(toInputString(0.00000123456789, 18), '0.00000123457');
  assert.equal(toInputString(1.5, 6), '1.5');
  assert.equal(toInputString(0.123456789, 2), '0.12');
});
