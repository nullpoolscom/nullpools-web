import { useCallback, useEffect, useRef, useState } from 'react';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import type { EvmChainInfo } from '../../lib/evmChains';
import { vaultAbi } from '../../lib/vault/abi';
import { readTokenMeta, type TokenMeta } from '../../lib/vault/chain';
import { listMarketPairs, readPool, readShares, sortTokens, type Pool } from '../../lib/vault/pools';
import { publicClientFor } from './data';

const STORE = 'nullpools.markets.v1';
const SCAN_BLOCKS = 500_000n;

export interface Market {
  pool: Pool;
  meta0: TokenMeta;
  meta1: TokenMeta;
  /** The unlocked account's liquidity shares in this pool. */
  shares: bigint;
  /** The unlocked account's vault balances of the two tokens. */
  bal0: bigint;
  bal1: bigint;
}

export interface MarketsView {
  markets: Market[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
  /** Remember a pair found by hand or just created, so it shows up without a log scan. */
  remember: (a: Address, b: Address) => void;
}

const loadPairs = (chainId: number): [Address, Address][] => {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Record<string, [string, string][]>;
    return (all[chainId] ?? []).filter(([a, b]) => isAddress(a) && isAddress(b)).map(([a, b]) => [getAddress(a), getAddress(b)]);
  } catch {
    return [];
  }
};

const savePair = (chainId: number, a: Address, b: Address) => {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Record<string, [string, string][]>;
    const [t0, t1] = sortTokens(a, b);
    const list = all[chainId] ?? [];
    if (!list.some(([x, y]) => x.toLowerCase() === t0.toLowerCase() && y.toLowerCase() === t1.toLowerCase())) all[chainId] = [...list, [t0, t1]];
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* storage unavailable: the pair just won't persist */
  }
};

/** Markets on the chosen chain: pairs found in MarketCreated logs plus pairs this browser remembers. */
export function useMarkets(chain: EvmChainInfo, accountId: Hex | null): MarketsView {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const metas = useRef(new Map<string, TokenMeta>());
  const seq = useRef(0);

  useEffect(() => { setMarkets([]); setError(null); metas.current.clear(); }, [chain.chainId]);

  useEffect(() => {
    const pub = publicClientFor(chain);
    const vault = chain.vault;
    if (!pub || !vault) { setMarkets([]); return; }
    const run = ++seq.current;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const latest = await pub.getBlockNumber();
        const floor = chain.vaultFromBlock ?? (latest > SCAN_BLOCKS ? latest - SCAN_BLOCKS : 0n);
        const found = await listMarketPairs(pub, vault, { fromBlock: floor }).catch(() => [] as [Address, Address][]);
        const pairs = new Map<string, [Address, Address]>();
        for (const [a, b] of [...found, ...loadPairs(chain.chainId)]) {
          const [t0, t1] = sortTokens(a, b);
          pairs.set(`${t0}:${t1}`.toLowerCase(), [t0, t1]);
        }
        const meta = async (t: Address): Promise<TokenMeta> => {
          const key = t.toLowerCase();
          const hit = metas.current.get(key);
          if (hit) return hit;
          const m = await readTokenMeta(pub, t, chain.nativeSymbol);
          metas.current.set(key, m);
          return m;
        };
        const rows = await Promise.all([...pairs.values()].map(async ([t0, t1]): Promise<Market | null> => {
          try {
            const pool = await readPool(pub, vault, t0, t1);
            if (!pool) return null;
            const [meta0, meta1] = await Promise.all([meta(pool.token0), meta(pool.token1)]);
            let shares = 0n, bal0 = 0n, bal1 = 0n;
            if (accountId) {
              [shares, bal0, bal1] = await Promise.all([
                readShares(pub, vault, pool.id, accountId),
                pub.readContract({ address: vault, abi: vaultAbi, functionName: 'balanceOf', args: [accountId, pool.token0] }),
                pub.readContract({ address: vault, abi: vaultAbi, functionName: 'balanceOf', args: [accountId, pool.token1] }),
              ]);
            }
            return { pool, meta0, meta1, shares, bal0, bal1 };
          } catch {
            return null; // a token that is not a plain ERC-20 on this chain; skip the row
          }
        }));
        if (cancelled || run !== seq.current) return;
        setMarkets(rows.filter((m): m is Market => m !== null).sort((a, b) => Number(b.pool.reserve0 > a.pool.reserve0) - Number(b.pool.reserve0 < a.pool.reserve0)));
        setError(null);
      } catch {
        if (!cancelled) setError(typeof navigator !== 'undefined' && !navigator.onLine ? 'You are offline.' : 'Could not read markets from the RPC. Try again in a moment.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [chain, accountId, tick]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const remember = useCallback((a: Address, b: Address) => { savePair(chain.chainId, a, b); setTick((t) => t + 1); }, [chain.chainId]);
  return { markets, loading, error, refresh, remember };
}
