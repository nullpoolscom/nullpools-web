/**
 * Token logos and USD prices from the public DexScreener API, looked up by chain and contract address.
 * Nothing here is needed to trade: when a lookup fails the app falls back to a letter badge and manual amounts.
 */
import type { TokenMeta } from '../vault/chain';
import { NATIVE_TOKEN } from '../vault/abi';

/** A price is only trusted from a pair holding at least this much liquidity (USD). */
export const MIN_PRICE_LIQUIDITY_USD = 5_000;

const API = 'https://api.dexscreener.com';
const TTL_MS = 10 * 60_000;

/** DexScreener chain slugs that differ from our chain ids. Every other id is used as is; an unknown slug just finds nothing. */
const SLUG: Record<string, string> = { bnb: 'bsc' };
export const dexChainSlug = (chainKey: string): string => SLUG[chainKey] ?? chainKey;

/** Wrapped native token per chain id, used to price the native coin. OP Stack chains share the predeploy address. */
const OP_WETH = '0x4200000000000000000000000000000000000006';
const WRAPPED_NATIVE: Record<number, string> = {
  1: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  10: OP_WETH, 8453: OP_WETH, 34443: OP_WETH, 7777777: OP_WETH, 57073: OP_WETH, 130: OP_WETH, 480: OP_WETH, 1868: OP_WETH, 1135: OP_WETH,
  42161: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  56: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
  137: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  43114: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
  59144: '0xe5D7C2a44FfDDf6b295A15c148167daaAf5Cf34f',
  534352: '0x5300000000000000000000000000000000000004',
  81457: '0x4300000000000000000000000000000000000004',
  // Confirmed against chain docs, Chainlink CCIP's directory, a block explorer, or two or more market data sites.
  4663: '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73', // WETH, Robinhood Chain docs
  4326: OP_WETH, // WETH, MegaETH docs
  143: '0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A', // WMON
  146: '0x039e2fB66102314Ce7b64Ce5Ce3E5183bc94aD38', // wS, verified on sonicscan
  999: '0x5555555555555555555555555555555555555555', // WHYPE
  99901: '0xbA876237B0F021A6c6D852d6c26E107997cC5E81', // WHYPE on Elysium, priced by DexScreener on elysium directly
  80094: '0x6969696969696969696969696969696969696969', // WBERA, Chainlink CCIP directory
  9745: '0x6100E367285b01F48D07953803A2d8dCA5D19873', // WXPL, Chainlink CCIP directory
  5000: '0x78c1b0C915c4FAA5FffA6CAbf0219DA63d7f4cb8', // WMNT
  1329: '0xE30feDd158A2e3b13e9badaeABaFc5516e95e8C7', // WSEI, Sei docs
  1116: '0x40375C92d9FAf44d2f9db9Bd9ba41a3317a2404f', // WCORE
  167000: '0xA51894664A773981C6C112C43ce576f315d5b1B6', // WETH on Taiko
  100: '0xe91D153E0b41518A2Ce8Dd3D7944Fa863463a97d', // WXDAI, Gnosis Chain docs
  1284: '0xAcc15dC74880C9944775448304B263D191c6077F', // WGLMR, Moonbeam docs
  1285: '0x98878B06940aE243284CA214f92Bb71a2b032B8A', // WMOVR, Moonbeam docs
  169: '0x0Dc808adcE2099A9F62AA87D9670745AbA741746', // WETH on Manta Pacific
  252: '0xFC00000000000000000000000000000000000006', // wfrxETH on Fraxtal, fraxscan
  204: OP_WETH, // WBNB on opBNB, BNB Chain docs
  747474: '0xEE7D8BCFb72bC1880D0Cf19822eB0A2e6577aB62', // WETH on Katana; Chainlink CCIP shows only the first and last four characters
  25: '0x5C7F8A570d578ED84E63fdFA7b1eE72dEae1AE23', // WCRO
  1313161554: '0xC9BdeEd33CD01541e1eeD10f90519d2C06Fe3feB', // WETH on Aurora
  14: '0x1D80c49BbBCd1C0911346656B529DF9E5c2F783d', // WFLR
  33139: '0x48b62137EdfA95a428D35C09E44256a739F6B557', // WAPE, priced on DexScreener
  42220: '0x471EcE3750Da237f93B8E339c536989b8978a438', // CELO as an ERC-20, Celo docs (CELO has no separate wrapped token)
};

/**
 * The address to look up for a token: itself, or the wrapped coin for the native one.
 * For the native coin on a chain without a known wrapped address, a wrapped token the user already listed is used.
 */
export function priceAddressFor(chainId: number, nativeSymbol: string, meta: TokenMeta | undefined, listed: readonly TokenMeta[]): string | null {
  if (!meta) return null;
  if (meta.address.toLowerCase() !== NATIVE_TOKEN) return meta.address;
  const known = WRAPPED_NATIVE[chainId];
  if (known) return known;
  const wrapped = `W${nativeSymbol}`.toUpperCase();
  return listed.find((t) => t.symbol.toUpperCase() === wrapped)?.address ?? null;
}

export interface TokenMarketInfo {
  /** USD price from the most liquid pair with at least MIN_PRICE_LIQUIDITY_USD, or null. */
  priceUsd: number | null;
  /** Liquidity of the pair the price came from; the most liquid pair's value when there is no trusted price. */
  liquidityUsd: number;
  /** https image URL, or null. */
  imageUrl: string | null;
}

interface RawPair {
  baseToken?: { address?: string };
  quoteToken?: { address?: string };
  priceUsd?: string | null;
  priceNative?: string | null;
  liquidity?: { usd?: number | null } | null;
  info?: { imageUrl?: string | null } | null;
}

const num = (v: unknown): number => { const n = typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN; return Number.isFinite(n) ? n : NaN; };

/** Pure: reduces the pairs DexScreener returns for one token to a price and a logo. */
export function summarizeTokenPairs(pairs: readonly RawPair[], token: string): TokenMarketInfo {
  const t = token.toLowerCase();
  const rows = pairs.map((p) => {
    const isBase = p.baseToken?.address?.toLowerCase() === t;
    const isQuote = p.quoteToken?.address?.toLowerCase() === t;
    const liq = num(p.liquidity?.usd);
    let price = NaN;
    if (isBase) price = num(p.priceUsd);
    else if (isQuote) { const u = num(p.priceUsd), n = num(p.priceNative); if (u > 0 && n > 0) price = u / n; }
    const img = isBase && typeof p.info?.imageUrl === 'string' && p.info.imageUrl.startsWith('https://') ? p.info.imageUrl : null;
    return { liq: Number.isFinite(liq) ? liq : 0, price, img, ok: isBase || isQuote };
  }).filter((r) => r.ok).sort((a, b) => b.liq - a.liq);
  const best = rows.find((r) => r.price > 0 && r.liq >= MIN_PRICE_LIQUIDITY_USD);
  return {
    priceUsd: best ? best.price : null,
    liquidityUsd: best ? best.liq : rows[0]?.liq ?? 0,
    imageUrl: rows.find((r) => r.img)?.img ?? null,
  };
}

/**
 * What a lookup found. `notfound` means DexScreener answered and knows nothing about the token (a brand-new token,
 * say). `error` means the call itself failed (rate limit, network, server error), which says nothing about the token.
 */
export type TokenLookup = { status: 'ok'; info: TokenMarketInfo } | { status: 'notfound' } | { status: 'error' };

const cache = new Map<string, { at: number; ttl: number; value: TokenLookup }>();
const inflight = new Map<string, Promise<TokenLookup>>();
const OK_TTL_MS = TTL_MS;
const NOTFOUND_TTL_MS = 2 * 60_000;
/** Waits between the retries of a failed call. A test may empty it. */
export const lookupConfig = { retryDelaysMs: [600, 1_500] };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function dexLookup(chainKey: string, address: string): Promise<TokenLookup> {
  const res = await fetch(`${API}/tokens/v1/${encodeURIComponent(dexChainSlug(chainKey))}/${address}`);
  if (res.status === 429 || res.status >= 500) return { status: 'error' };
  if (!res.ok) return { status: 'notfound' };
  const body = (await res.json()) as unknown;
  if (!Array.isArray(body) || body.length === 0) return { status: 'notfound' };
  const info = summarizeTokenPairs(body as RawPair[], address);
  // pairs came back but none holds this token on a side we can read
  if (info.priceUsd === null && info.liquidityUsd === 0 && info.imageUrl === null) return { status: 'notfound' };
  return { status: 'ok', info };
}

/** GeckoTerminal network ids, taken from its own /networks list. Chains missing here have no second source. */
const GECKO_NETWORK: Record<string, string> = {
  ethereum: 'eth', bnb: 'bsc', polygon: 'polygon_pos', avalanche: 'avax', moonriver: 'movr', cronos: 'cro', aurora: 'aurora',
  arbitrum: 'arbitrum', celo: 'celo', gnosis: 'xdai', moonbeam: 'glmr', optimism: 'optimism', flare: 'flare', core: 'core',
  mantle: 'mantle', linea: 'linea', base: 'base', opbnb: 'opbnb', sei: 'sei-network', manta: 'manta-pacific', scroll: 'scroll',
  mode: 'mode', fraxtal: 'fraxtal', zora: 'zora-network', taiko: 'taiko', robinhood: 'robinhood', sonic: 'sonic',
  apechain: 'apechain', elysium: 'elysium', hyperevm: 'hyperevm', ink: 'ink', soneium: 'soneium', lisk: 'lisk', berachain: 'berachain', unichain: 'unichain', katana: 'katana', plasma: 'plasma', monad: 'monad', megaeth: 'megaeth', worldchain: 'world-chain',
};
export const geckoNetwork = (chainKey: string): string | null => GECKO_NETWORK[chainKey] ?? null;

/** Pure: reads GeckoTerminal's token answer. The price counts only with at least MIN_PRICE_LIQUIDITY_USD of reserves behind it. */
export function summarizeGeckoToken(body: unknown): TokenMarketInfo | null {
  const a = (body as { data?: { attributes?: Record<string, unknown> } } | null)?.data?.attributes;
  if (!a) return null;
  const price = num(a.price_usd), reserve = num(a.total_reserve_in_usd);
  const img = typeof a.image_url === 'string' && a.image_url.startsWith('https://') && !a.image_url.includes('missing') ? a.image_url : null;
  const liq = Number.isFinite(reserve) ? reserve : 0;
  return { priceUsd: price > 0 && liq >= MIN_PRICE_LIQUIDITY_USD ? price : null, liquidityUsd: liq, imageUrl: img };
}

async function geckoLookup(network: string, address: string): Promise<TokenLookup> {
  const res = await fetch(`https://api.geckoterminal.com/api/v2/networks/${encodeURIComponent(network)}/tokens/${address}`, { headers: { accept: 'application/json;version=20230302' } });
  if (res.status === 429 || res.status >= 500) return { status: 'error' };
  if (!res.ok) return { status: 'notfound' };
  const info = summarizeGeckoToken(await res.json().catch(() => null));
  return info ? { status: 'ok', info } : { status: 'notfound' };
}

const hasPrice = (r: TokenLookup) => r.status === 'ok' && r.info.priceUsd !== null;

/**
 * DexScreener first; GeckoTerminal when DexScreener has no usable price. A token counts as unpriced only when every source
 * that covers the chain answered and had none. If any of them failed, the answer is `error`, never `notfound`.
 */
async function lookupOnce(chainKey: string, address: string): Promise<TokenLookup> {
  const dex = await dexLookup(chainKey, address).catch((): TokenLookup => ({ status: 'error' }));
  if (hasPrice(dex)) return dex;
  const net = geckoNetwork(chainKey);
  if (!net) return dex;
  const gecko = await geckoLookup(net, address).catch((): TokenLookup => ({ status: 'error' }));
  if (hasPrice(gecko)) {
    const img = dex.status === 'ok' ? dex.info.imageUrl : null;
    return gecko.status === 'ok' && img && !gecko.info.imageUrl ? { status: 'ok', info: { ...gecko.info, imageUrl: img } } : gecko;
  }
  if (dex.status === 'error' || gecko.status === 'error') return { status: 'error' };
  // both answered without a trusted price: keep whichever knows the logo and liquidity
  if (dex.status === 'ok') return dex;
  return gecko;
}

/** Looks one token up, retrying a failed call twice. Answers are cached; a failure is never cached, and an older good answer is returned instead of a failure. */
export function fetchTokenLookup(chainKey: string, address: string): Promise<TokenLookup> {
  const key = `${chainKey}:${address.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return Promise.resolve(hit.value);
  const running = inflight.get(key);
  if (running) return running;
  const run = (async (): Promise<TokenLookup> => {
    let result: TokenLookup = { status: 'error' };
    for (let i = 0; i <= lookupConfig.retryDelaysMs.length; i++) {
      try { result = await lookupOnce(chainKey, address); } catch { result = { status: 'error' }; }
      if (result.status !== 'error' || i === lookupConfig.retryDelaysMs.length) break;
      await sleep(lookupConfig.retryDelaysMs[i]!);
    }
    if (result.status === 'error') return hit && hit.value.status === 'ok' ? hit.value : result;
    cache.set(key, { at: Date.now(), ttl: result.status === 'ok' ? OK_TTL_MS : NOTFOUND_TTL_MS, value: result });
    return result;
  })().finally(() => inflight.delete(key));
  inflight.set(key, run);
  return run;
}

/** Amount of the other token that has the same USD value. Returns null when a price is missing. */
export function matchingAmount(amount: number, fromPriceUsd: number | null | undefined, toPriceUsd: number | null | undefined): number | null {
  if (!(amount > 0) || !fromPriceUsd || !toPriceUsd || !(fromPriceUsd > 0) || !(toPriceUsd > 0)) return null;
  const v = (amount * fromPriceUsd) / toPriceUsd;
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** A decimal string for an input box: six significant digits, no exponent, no trailing zeros, never more than `decimals` places. */
export function toInputString(x: number, decimals: number): string {
  const places = Math.min(Math.max(decimals, 0), 18);
  const rounded = Number(x.toPrecision(6));
  const s = rounded.toFixed(places);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

export interface TokenHit { address: string; symbol: string; name: string; liquidityUsd: number }

interface SearchPair {
  chainId?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string; name?: string; symbol?: string };
  liquidity?: { usd?: number | null } | null;
}

/** Pure: tokens on one chain whose symbol or name contains the query, ranked by the best liquidity of any pair they trade in. */
export function summarizeTokenSearch(pairs: readonly SearchPair[], slug: string, query: string, limit = 6): TokenHit[] {
  const n = query.trim().toLowerCase();
  const best = new Map<string, TokenHit>();
  for (const p of pairs) {
    if (p.chainId !== slug) continue;
    const liq = num(p.liquidity?.usd);
    for (const t of [p.baseToken, p.quoteToken]) {
      const address = t?.address;
      if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address) || !t?.symbol) continue;
      if (!t.symbol.toLowerCase().includes(n) && !(t.name ?? '').toLowerCase().includes(n)) continue;
      const key = address.toLowerCase();
      const liquidityUsd = Number.isFinite(liq) ? liq : 0;
      const old = best.get(key);
      if (!old || liquidityUsd > old.liquidityUsd) best.set(key, { address, symbol: t.symbol.slice(0, 20), name: (t.name ?? '').slice(0, 40), liquidityUsd });
    }
  }
  return [...best.values()].sort((a, b) => b.liquidityUsd - a.liquidityUsd).slice(0, limit);
}

/** Searches DexScreener for tokens by name or symbol on one chain. Returns null when the search itself fails, so the caller can say so. */
export async function searchTokens(chainKey: string, query: string, signal?: AbortSignal): Promise<TokenHit[] | null> {
  try {
    const res = await fetch(`${API}/latest/dex/search?q=${encodeURIComponent(query.trim())}`, { signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { pairs?: SearchPair[] | null };
    return summarizeTokenSearch(body.pairs ?? [], dexChainSlug(chainKey), query);
  } catch { return null; }
}
