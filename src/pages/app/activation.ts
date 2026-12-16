import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { EvmChainInfo } from '../../lib/evmChains';
import { hasCode } from '../../lib/vault/activation';
import { publicClientFor } from './data';

/** active = vault code found, inactive = none there, unknown = the public RPC did not answer. */
export type ChainStatus = 'checking' | 'active' | 'inactive' | 'unknown';

export interface ActivationView {
  status: Record<string, ChainStatus>;
  of: (c: EvmChainInfo) => ChainStatus;
  /** Chains where the vault is live. */
  active: EvmChainInfo[];
  /** Check one chain again, or all of them. */
  refresh: (c?: EvmChainInfo) => void;
}

const CACHE = 'nullpools.activation.v1';
const TTL_MS = 10 * 60_000;

function readCache(): Record<string, { s: ChainStatus; t: number }> {
  try { return JSON.parse(window.sessionStorage.getItem(CACHE) ?? '{}'); } catch { return {}; }
}
function writeCache(id: string, s: ChainStatus) {
  try { const all = readCache(); all[id] = { s, t: Date.now() }; window.sessionStorage.setItem(CACHE, JSON.stringify(all)); } catch { /* storage unavailable */ }
}

async function probe(chain: EvmChainInfo): Promise<ChainStatus> {
  if (!chain.vault) return 'inactive';
  const pub = publicClientFor(chain);
  if (!pub) return 'unknown';
  try {
    const found = await Promise.race([hasCode(pub, chain.vault), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 10_000))]);
    return found ? 'active' : 'inactive';
  } catch {
    return 'unknown';
  }
}

/** Looks on every chain, once per ten minutes, for the vault's code at its fixed address. */
export function useActivation(chains: readonly EvmChainInfo[]): ActivationView {
  const [status, setStatus] = useState<Record<string, ChainStatus>>(() => {
    const cache = readCache(); const now = Date.now();
    return Object.fromEntries(chains.map((c) => [c.id, cache[c.id] && now - cache[c.id]!.t < TTL_MS && cache[c.id]!.s !== 'unknown' ? cache[c.id]!.s : 'checking']));
  });
  const running = useRef(new Set<string>());

  const check = useCallback(async (c: EvmChainInfo) => {
    if (running.current.has(c.id)) return;
    running.current.add(c.id);
    setStatus((p) => ({ ...p, [c.id]: 'checking' }));
    const s = await probe(c);
    running.current.delete(c.id);
    writeCache(c.id, s);
    setStatus((p) => ({ ...p, [c.id]: s }));
  }, []);

  useEffect(() => {
    for (const c of chains) if (status[c.id] === 'checking') void check(c);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback((c?: EvmChainInfo) => { if (c) void check(c); else chains.forEach((x) => void check(x)); }, [chains, check]);
  const of = useCallback((c: EvmChainInfo): ChainStatus => status[c.id] ?? 'checking', [status]);
  const active = useMemo(() => chains.filter((c) => status[c.id] === 'active'), [chains, status]);
  return useMemo(() => ({ status, of, active, refresh }), [status, of, active, refresh]);
}

/** Lets pickers deep in the tree show which chains are active without passing props through every dialog. */
export const ActivationContext = createContext<ActivationView | null>(null);
export const useActivationView = () => useContext(ActivationContext);
