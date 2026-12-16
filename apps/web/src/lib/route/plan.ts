import type { RouteAsset } from './types';
import { assetKey } from './types';

/** Native asset of each chain on the exchange (checked against its live list; see `supported`). */
export const NATIVE_ROUTE_ASSET: Record<number, RouteAsset> = {
  1: { ticker: 'eth', network: 'eth' },
  8453: { ticker: 'eth', network: 'base' },
  42161: { ticker: 'eth', network: 'arbitrum' },
  10: { ticker: 'eth', network: 'optimism' },
  4663: { ticker: 'eth', network: 'robinhood' },
  59144: { ticker: 'eth', network: 'lineaeth' },
  999: { ticker: 'hype', network: 'hyperevm' },
  137: { ticker: 'pol', network: 'matic' },
  146: { ticker: 's', network: 'sonic' },
  42220: { ticker: 'celo', network: 'celo' },
  80094: { ticker: 'bera', network: 'bera' },
  14: { ticker: 'flr', network: 'flr' },
  1116: { ticker: 'core', network: 'core' },
  1329: { ticker: 'sei', network: 'seievm' },
};

/** Middle chain. The vault itself stays on EVM chains; this is only a stop on the way. */
export const MIDDLE: RouteAsset = { ticker: 'strk', network: 'starknet' };

export interface ExchangeCurrency { ticker: string; network: string; enabled: boolean; floating: boolean; addressPattern: string | null }

export function routeAssetFor(chainId: number): RouteAsset | null {
  return NATIVE_ROUTE_ASSET[chainId] ?? null;
}

/** True when the live list has this asset enabled with a floating rate. */
export function supported(list: ExchangeCurrency[], a: RouteAsset): boolean {
  return list.some((c) => c.ticker === a.ticker && c.network === a.network && c.enabled && c.floating);
}

export interface Hop { from: RouteAsset; to: RouteAsset }

/**
 * The exchange refuses a pair whose two sides are the same asset, so those always go through the middle
 * chain. Other pairs go straight unless `extraHop` asks for the detour.
 */
export function planHops(from: RouteAsset, to: RouteAsset, extraHop: boolean): Hop[] {
  const same = assetKey(from) === assetKey(to);
  if (same || extraHop) return [{ from, to: MIDDLE }, { from: MIDDLE, to }];
  return [{ from, to }];
}

export function addressPatternFor(list: ExchangeCurrency[], a: RouteAsset): RegExp | null {
  const p = list.find((c) => c.ticker === a.ticker && c.network === a.network)?.addressPattern;
  if (!p) return null;
  try { return new RegExp(p); } catch { return null; }
}
