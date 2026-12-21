import { useCallback, useEffect, useRef, useState } from 'react';
import { getAddress, isAddress, type Address, type Hex } from 'viem';
import { activeEvmChains, type EvmChainInfo } from '../../lib/evmChains';
import { vaultAbi } from '../../lib/vault/abi';
import { listIndexedMarkets } from '../../lib/vault/api';
import { readTokenMeta, type TokenMeta } from '../../lib/vault/chain';
import { scanMarketPairs, readPool, readShares, sortTokens, type Pool } from '../../lib/vault/pools';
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
        // The API keeps every market in its database, so no log scan is needed. Only when it cannot be reached does the page read the chain itself.
        const indexed = await listIndexedMarkets(chain.chainId).catch(() => null);
        let found: [Address, Address][] = indexed ? indexed.map((m) => [m.token0, m.token1]) : [];
        let scanProblem: string | null = null;
        if (!indexed) {
          const latest = await pub.getBlockNumber();
          const floor = chain.vaultFromBlock ?? (latest > SCAN_BLOCKS ? latest - SCAN_BLOCKS : 0n);
          const scan = await scanMarketPairs(pub, vault, { fromBlock: floor }).catch(() => null);
          found = scan?.pairs ?? [];
          scanProblem = scan === null ? 'Could not load the market list, so only markets this browser knows are shown. Try again in a moment.' : scan.failed > 0 ? 'Part of the chain could not be searched, so some markets may be missing. Try again in a moment.' : null;
        }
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
        setError(scanProblem);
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
    const changed = () => setTick((t) => t + 1);
    window.addEventListener('np-markets-changed', changed);
    return () => { window.clearInterval(id); window.removeEventListener('np-markets-changed', changed); };
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const remember = useCallback((a: Address, b: Address) => { savePair(chain.chainId, a, b); setTick((t) => t + 1); }, [chain.chainId]);
  return { markets, loading, error, refresh, remember };
}

/** True when the account holds shares in the pool, or created it and has fees to claim. */
export function isPosition(m: Pick<Market, 'shares' | 'pool'>, accountId: string | null): boolean {
  if (m.shares > 0n) return true;
  return !!accountId && m.pool.creator.toLowerCase() === accountId.toLowerCase() && (m.pool.owed0 > 0n || m.pool.owed1 > 0n);
}

export interface Position { chain: EvmChainInfo; market: Market }

/**
 * The account's liquidity positions on every chain at once. The pool list comes from the API's database, so only pools that
 * exist are read from their chains, and only for this account.
 */
export function useAllPositions(accountId: Hex | null): { positions: Position[]; loading: boolean } {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const metas = useRef(new Map<string, TokenMeta>());
  const seq = useRef(0);

  useEffect(() => {
    if (!accountId) { setPositions([]); return; }
    const run = ++seq.current;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const indexed = await listIndexedMarkets().catch(() => null);
        if (!indexed) return;
        const rows = await Promise.all(indexed.map(async (im): Promise<Position | null> => {
          const chain = activeEvmChains.find((c) => c.chainId === im.chainId);
          const pub = chain ? publicClientFor(chain) : null;
          if (!chain || !pub || !chain.vault) return null;
          try {
            const pool = await readPool(pub, chain.vault, im.token0, im.token1);
            if (!pool) return null;
            const shares = await readShares(pub, chain.vault, pool.id, accountId);
            if (!isPosition({ shares, pool }, accountId)) return null;
            const meta = async (t: Address): Promise<TokenMeta> => {
              const key = `${chain.chainId}:${t.toLowerCase()}`;
              const hit = metas.current.get(key);
              if (hit) return hit;
              const m = await readTokenMeta(pub, t, chain.nativeSymbol);
              metas.current.set(key, m);
              return m;
            };
            const [meta0, meta1] = await Promise.all([meta(pool.token0), meta(pool.token1)]);
            return { chain, market: { pool, meta0, meta1, shares, bal0: 0n, bal1: 0n } };
          } catch {
            return null;
          }
        }));
        if (cancelled || run !== seq.current) return;
        setPositions(rows.filter((r): r is Position => r !== null));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [accountId, tick]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    const changed = () => setTick((t) => t + 1);
    window.addEventListener('np-markets-changed', changed);
    return () => { window.clearInterval(id); window.removeEventListener('np-markets-changed', changed); };
  }, []);

  return { positions, loading };
}
