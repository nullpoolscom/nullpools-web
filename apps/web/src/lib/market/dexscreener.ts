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

const cache = new Map<string, { at: number; value: Promise<TokenMarketInfo | null> }>();

/** Looks one token up. Resolves null when the API is unreachable or knows nothing; results are cached for ten minutes. */
export function fetchTokenInfo(chainKey: string, address: string): Promise<TokenMarketInfo | null> {
  const key = `${chainKey}:${address.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = (async () => {
    try {
      const res = await fetch(`${API}/tokens/v1/${encodeURIComponent(dexChainSlug(chainKey))}/${address}`);
      if (!res.ok) return null;
      const body = (await res.json()) as unknown;
      if (!Array.isArray(body) || body.length === 0) return null;
      return summarizeTokenPairs(body as RawPair[], address);
    } catch {
      return null;
    }
  })();
  cache.set(key, { at: Date.now(), value });
  value.then((v) => { if (v === null) cache.delete(key); });
  return value;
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
