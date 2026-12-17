import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPublicClient, createWalletClient, custom, getAddress, http, isAddress, type Address, type EIP1193Provider, type Hex, type PublicClient, type WalletClient } from 'viem';
import { viemChainFor, type EvmChainInfo } from '../../lib/evmChains';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { defaultStableFor } from '../../lib/vault/defaultTokens';
import { readExecutor, readTokenMeta, readVaultState, readWalletBalance, type TokenMeta } from '../../lib/vault/chain';

const STORE = 'nullpools.tokens.v1';

function loadTokens(chainId: number): Address[] {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Record<string, string[]>;
    return (all[chainId] ?? []).filter((t) => isAddress(t)).map((t) => getAddress(t));
  } catch {
    return [];
  }
}

function saveTokens(chainId: number, tokens: Address[]) {
  try {
    const all = JSON.parse(window.localStorage.getItem(STORE) ?? '{}') as Record<string, string[]>;
    all[chainId] = tokens;
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* storage unavailable: the list just won't persist */
  }
}

/** Adds tokens to a chain's saved list without opening that chain, e.g. before sending the person to the swap page there. */
export function rememberTokens(chainId: number, tokens: Address[]) {
  const have = loadTokens(chainId);
  const add = tokens.filter((a) => a.toLowerCase() !== NATIVE_TOKEN && !have.some((h) => h.toLowerCase() === a.toLowerCase()));
  if (add.length) saveTokens(chainId, [...have, ...add]);
}

const clients = new Map<number, PublicClient>();
export function publicClientFor(chain: EvmChainInfo): PublicClient | null {
  if (!chain.rpcUrl) return null;
  let c = clients.get(chain.chainId);
  if (!c) {
    const viemChain = viemChainFor(chain);
    c = createPublicClient({ chain: viemChain, transport: http(viemChain.rpcUrls.default.http[0]) }) as PublicClient;
    clients.set(chain.chainId, c);
  }
  return c;
}

export interface WalletLink {
  address?: Address;
  provider?: EIP1193Provider;
  chainId?: number;
  connect: () => void;
  switchChain: (chainId: number) => Promise<void>;
}

/** A wallet client for the chosen chain, switching the wallet over first when it sits on another one. */
export function useWalletClient(link: WalletLink, chain: EvmChainInfo) {
  return useCallback(async (): Promise<WalletClient> => {
    if (!link.address || !link.provider) throw new Error('Connect a wallet first.');
    if (link.chainId !== chain.chainId) await link.switchChain(chain.chainId);
    return createWalletClient({ account: link.address, chain: viemChainFor(chain), transport: custom(link.provider) });
  }, [link, chain]);
}

export interface VaultView {
  tokens: TokenMeta[];
  vault: Record<string, bigint>;
  wallet: Record<string, bigint>;
  keyRegistered: boolean;
  executor: Address | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
  addToken: (address: string) => Promise<void>;
  removeToken: (address: Address) => void;
}

export function useVaultView(chain: EvmChainInfo, accountId: Hex | null, owner: Address | undefined): VaultView {
  const [saved, setExtra] = useState<Address[]>(() => loadTokens(chain.chainId));
  // The chain's stablecoin comes right after the native coin, then the tokens the person added.
  const stable = defaultStableFor(chain.chainId)?.address;
  const extra = useMemo<Address[]>(() => (stable ? [stable, ...saved.filter((a) => a.toLowerCase() !== stable.toLowerCase())] : saved), [stable, saved]);
  const [metas, setMetas] = useState<Record<string, TokenMeta>>({});
  const [vault, setVault] = useState<Record<string, bigint>>({});
  const [wallet, setWallet] = useState<Record<string, bigint>>({});
  const [keyRegistered, setKeyRegistered] = useState(false);
  const [executor, setExecutor] = useState<Address | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => { setExtra(loadTokens(chain.chainId)); setMetas({}); setVault({}); setWallet({}); setExecutor(null); setKeyRegistered(false); }, [chain.chainId]);

  const tokens = useMemo<TokenMeta[]>(() => {
    const native: TokenMeta = { address: NATIVE_TOKEN, symbol: chain.nativeSymbol, decimals: 18 };
    return [native, ...extra.map((a) => metas[a.toLowerCase()]).filter((m): m is TokenMeta => Boolean(m))];
  }, [chain.nativeSymbol, extra, metas]);

  useEffect(() => {
    const pub = publicClientFor(chain);
    if (!pub) { setError('No public RPC is configured for this chain yet.'); return; }
    const run = ++seq.current;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const fresh: Record<string, TokenMeta> = {};
        await Promise.all(extra.map(async (a) => {
          if (metas[a.toLowerCase()]) return;
          try { fresh[a.toLowerCase()] = await readTokenMeta(pub, a, chain.nativeSymbol); } catch { /* not an ERC-20 on this chain */ }
        }));
        if (cancelled || run !== seq.current) return;
        if (Object.keys(fresh).length) setMetas((m) => ({ ...m, ...fresh }));
        const list = [NATIVE_TOKEN as Address, ...extra];
        if (chain.vault && accountId) {
          const state = await readVaultState(pub, chain.vault, accountId, list);
          if (cancelled || run !== seq.current) return;
          setVault(state.balances);
          setKeyRegistered(state.keyRegistered);
          if (!executor) setExecutor(await readExecutor(pub, chain.vault).catch(() => null));
        }
        if (owner) {
          const entries = await Promise.all(list.map(async (t) => [t.toLowerCase(), await readWalletBalance(pub, owner, t).catch(() => 0n)] as const));
          if (cancelled || run !== seq.current) return;
          setWallet(Object.fromEntries(entries));
        }
        setError(null);
      } catch (e) {
        if (!cancelled) setError(typeof navigator !== 'undefined' && !navigator.onLine ? 'You are offline. Balances load again when you reconnect.' : 'Could not read balances from the RPC. Try again in a moment.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chain, accountId, owner, extra, tick]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 20_000);
    return () => window.clearInterval(id);
  }, []);

  const addToken = useCallback(async (text: string) => {
    const t = text.trim();
    if (!isAddress(t)) throw new Error('That is not a valid token address.');
    const address = getAddress(t);
    if (address.toLowerCase() === NATIVE_TOKEN || extra.some((e) => e === address)) return;
    const pub = publicClientFor(chain);
    if (!pub) throw new Error('No public RPC is configured for this chain yet.');
    const meta = await readTokenMeta(pub, address, chain.nativeSymbol).catch(() => { throw new Error('This address is not an ERC-20 token on this chain.'); });
    setMetas((m) => ({ ...m, [address.toLowerCase()]: meta }));
    const next = [...saved, address];
    saveTokens(chain.chainId, next);
    setExtra(next);
  }, [chain, extra, saved]);

  const removeToken = useCallback((address: Address) => {
    const next = saved.filter((e) => e !== address);
    saveTokens(chain.chainId, next);
    setExtra(next);
  }, [chain.chainId, saved]);

  return { tokens, vault, wallet, keyRegistered, executor, loading, error, refresh: () => setTick((t) => t + 1), addToken, removeToken };
}
