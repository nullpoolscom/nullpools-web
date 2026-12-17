import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchTokenLookup, geckoNetwork, lookupConfig, summarizeGeckoToken, matchingAmount, summarizeTokenPairs, summarizeTokenSearch, toInputString } from './dexscreener';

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

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

test('lookup tells a failed call from a token the service does not know', async () => {
  lookupConfig.retryDelaysMs = [];
  const real = globalThis.fetch;
  try {
    globalThis.fetch = reply(429, {}) as typeof fetch;
    assert.deepEqual(await fetchTokenLookup('base', '0x00000000000000000000000000000000000000e1'), { status: 'error' });
    globalThis.fetch = (async () => { throw new Error('offline'); }) as typeof fetch;
    assert.deepEqual(await fetchTokenLookup('base', '0x00000000000000000000000000000000000000e2'), { status: 'error' });
    globalThis.fetch = reply(200, []) as typeof fetch;
    assert.deepEqual(await fetchTokenLookup('base', '0x00000000000000000000000000000000000000e3'), { status: 'notfound' });
    globalThis.fetch = reply(200, [{ baseToken: { address: '0x00000000000000000000000000000000000000e4' }, quoteToken: { address: W }, priceUsd: '2', liquidity: { usd: 9_000 } }]) as typeof fetch;
    const ok = await fetchTokenLookup('base', '0x00000000000000000000000000000000000000e4');
    assert.equal(ok.status === 'ok' && ok.info.priceUsd, 2);
  } finally { globalThis.fetch = real; }
});

test('a failure is not cached and does not wipe an earlier good answer', async () => {
  lookupConfig.retryDelaysMs = [];
  const real = globalThis.fetch;
  const tok = '0x00000000000000000000000000000000000000e5';
  try {
    globalThis.fetch = reply(500, {}) as typeof fetch;
    assert.equal((await fetchTokenLookup('base', tok)).status, 'error');
    globalThis.fetch = reply(200, [{ baseToken: { address: tok }, quoteToken: { address: W }, priceUsd: '3', liquidity: { usd: 9_000 } }]) as typeof fetch;
    assert.equal((await fetchTokenLookup('base', tok)).status, 'ok'); // the earlier failure did not stick
    globalThis.fetch = reply(429, {}) as typeof fetch;
    assert.equal((await fetchTokenLookup('base', tok)).status, 'ok'); // served from cache while the service rate-limits
  } finally { globalThis.fetch = real; }
});

test('GeckoTerminal fills in when DexScreener has no price, and a failed source is never read as "no price"', async () => {
  lookupConfig.retryDelaysMs = [];
  const real = globalThis.fetch;
  const tok = (n: number) => `0x00000000000000000000000000000000000000f${n}`;
  const gecko = (price: string, reserve: string) => ({ data: { attributes: { price_usd: price, total_reserve_in_usd: reserve, image_url: 'https://assets.example/t.png' } } });
  try {
    // DexScreener empty, GeckoTerminal priced: ok
    globalThis.fetch = (async (u: string) => String(u).includes('geckoterminal') ? new Response(JSON.stringify(gecko('4', '12000')), { status: 200 }) : new Response('[]', { status: 200 })) as typeof fetch;
    const a = await fetchTokenLookup('base', tok(1));
    assert.equal(a.status === 'ok' && a.info.priceUsd, 4);
    // DexScreener empty, GeckoTerminal rate-limited: error, not notfound
    globalThis.fetch = (async (u: string) => String(u).includes('geckoterminal') ? new Response('{}', { status: 429 }) : new Response('[]', { status: 200 })) as typeof fetch;
    assert.equal((await fetchTokenLookup('base', tok(2))).status, 'error');
    // both answered with nothing: notfound
    globalThis.fetch = (async (u: string) => new Response(String(u).includes('geckoterminal') ? '{}' : '[]', { status: String(u).includes('geckoterminal') ? 404 : 200 })) as typeof fetch;
    assert.equal((await fetchTokenLookup('base', tok(3))).status, 'notfound');
    // thin reserves: no trusted price
    assert.equal(summarizeGeckoToken(gecko('4', '900'))?.priceUsd, null);
    // a chain GeckoTerminal does not list (none of ours today) gets DexScreener only
    assert.equal(geckoNetwork('unlisted-chain'), null);
    globalThis.fetch = (async () => new Response('[]', { status: 200 })) as typeof fetch;
    assert.equal((await fetchTokenLookup('unlisted-chain', tok(4))).status, 'notfound');
  } finally { globalThis.fetch = real; }
});

test('token search keeps one chain, matches name or symbol, merges duplicates by best liquidity and ranks by it', () => {
  const A = '0x00000000000000000000000000000000000000a1';
  const B = '0x00000000000000000000000000000000000000b2';
  const hits = summarizeTokenSearch([
    { chainId: 'base', baseToken: { address: A, symbol: 'PEPE', name: 'Pepe' }, quoteToken: { address: B, symbol: 'WETH', name: 'Wrapped Ether' }, liquidity: { usd: 50_000 } },
    { chainId: 'base', baseToken: { address: A, symbol: 'PEPE', name: 'Pepe' }, quoteToken: { address: B, symbol: 'WETH', name: 'Wrapped Ether' }, liquidity: { usd: 900_000 } },
    { chainId: 'ethereum', baseToken: { address: '0x00000000000000000000000000000000000000c3', symbol: 'PEPE', name: 'Pepe' }, quoteToken: { address: B, symbol: 'WETH' }, liquidity: { usd: 9_000_000 } },
    { chainId: 'base', baseToken: { address: 'not-an-address', symbol: 'PEPE2' }, quoteToken: { address: B, symbol: 'WETH' }, liquidity: { usd: 1 } },
  ], 'base', 'pep');
  assert.equal(hits.length, 1);
  assert.equal(hits[0]!.address, A);
  assert.equal(hits[0]!.liquidityUsd, 900_000);
  assert.deepEqual(summarizeTokenSearch([], 'base', 'pep'), []);
});
