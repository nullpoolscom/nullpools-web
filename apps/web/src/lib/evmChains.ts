import { defineChain, getAddress, isAddress, type Address, type Chain } from 'viem';
import registry from './chains.json';

/**
 * EVM chains for the shared ownerless vault. Phase 1 is EVM only.
 * Public RPC endpoints only (see project RPC rule). Entries with `rpcUrl: null`
 * have no verified public endpoint yet and cannot be checked from the browser.
 */
export type ChainCompat = 'confirmed' | 'expected' | 'check';

export interface EvmChainInfo {
  id: string;
  name: string;
  /** Official chain logo served from /chains. */
  logo: string;
  chainId: number;
  nativeSymbol: string;
  nativeName: string;
  rpcUrl: string | null;
  explorerUrl: string | null;
  /** Layer-2 style chains pay an extra L1 data fee for the ~3.7 KB ML-DSA calldata. */
  l2: boolean;
  /**
   * How sure we are that the chain runs the Cancun opcodes the verifier needs (MCOPY):
   * confirmed = the chain's own docs say so, expected = same stack as a confirmed chain, check = unclear.
   * Activation always runs an on-chain test first, whatever this says.
   */
  compat: ChainCompat;
  /** Vault address once deployed (same CREATE2 address on every chain). */
  vault?: Address;
  /** Block the vault was deployed in on this chain. Market discovery scans logs from here. */
  vaultFromBlock?: bigint;
}

interface RegistryEntry { id: string; name: string; chainId: number; native: { symbol: string; name: string }; rpc: string; explorer: string | null; l2: boolean; compat: ChainCompat }

/** Logos that are PNG; the rest are SVG (including neutral monograms for chains without an official logo file). */
const PNG_LOGOS = new Set(['elysium', 'arbitrum', 'optimism', 'linea', 'scroll', 'mantle', 'manta', 'opbnb', 'avalanche', 'gnosis', 'celo', 'sonic', 'cronos', 'moonbeam', 'moonriver', 'aurora', 'sei', 'monad', 'megaeth', 'plasma']);

// Public RPC endpoints only (see project RPC rule). The list lives in chains.json (built from the public
// ethereum-lists/chains registry; see evm/chains/build.py). Two entries get a special endpoint below.
const baseChains: readonly EvmChainInfo[] = (registry as RegistryEntry[]).map((c) => ({
  id: c.id,
  name: c.name,
  logo: `/chains/${c.id}.${PNG_LOGOS.has(c.id) ? 'png' : 'svg'}`,
  chainId: c.chainId,
  nativeSymbol: c.native.symbol,
  nativeName: c.native.name,
  // Robinhood Chain goes through our own proxy; Elysium's endpoint can be overridden.
  rpcUrl: c.id === 'robinhood' ? '/api/robinhood-rpc' : c.id === 'elysium' ? (import.meta.env?.VITE_ELYSIUM_RPC_URL as string | undefined) || c.rpc : c.rpc,
  explorerUrl: c.explorer,
  l2: c.l2,
  compat: c.compat,
}));

// The vault lives at the same CREATE2 address on every chain. Set it once it is deployed.
const envVault = import.meta.env?.VITE_VAULT_ADDRESS as string | undefined;
const vaultAddress = envVault && isAddress(envVault, { strict: false }) ? getAddress(envVault) : undefined;

// Deployment block per chain, e.g. VITE_VAULT_FROM_BLOCK_8453=12345678. Without it the app scans the most recent blocks only.
const fromBlockFor = (chainId: number): bigint | undefined => {
  const raw = (import.meta.env as Record<string, string | undefined> | undefined)?.[`VITE_VAULT_FROM_BLOCK_${chainId}`];
  if (raw && /^\d+$/.test(raw)) return BigInt(raw);
  try {
    const stored = window.localStorage.getItem(`nullpools.vaultblock.${chainId}`);
    return stored && /^\d+$/.test(stored) ? BigInt(stored) : undefined;
  } catch {
    return undefined;
  }
};

/** Every supported chain. Whether the vault is live on one is checked on-chain (see pages/app/activation.ts). */
export const activeEvmChains: readonly EvmChainInfo[] = baseChains.map((c) => ({ ...c, vault: vaultAddress, vaultFromBlock: fromBlockFor(c.chainId) }));

function absoluteRpc(info: EvmChainInfo): string | null {
  if (!info.rpcUrl) return null;
  return typeof window !== 'undefined' ? new URL(info.rpcUrl, window.location.origin).toString() : info.rpcUrl;
}

export function viemChainFor(info: EvmChainInfo): Chain {
  const rpc = absoluteRpc(info) ?? 'http://localhost';
  return defineChain({
    id: info.chainId,
    name: info.name,
    nativeCurrency: { name: info.nativeName, symbol: info.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    ...(info.explorerUrl ? { blockExplorers: { default: { name: 'Explorer', url: info.explorerUrl } } } : {}),
  });
}

/**
 * The chain a wallet connection starts on. Ethereum comes first because every wallet already knows it. Starting on a
 * chain the wallet has never seen (Robinhood Chain, for one) makes MetaMask answer "Unrecognized chain ID" (4902)
 * and the connection is declined. The app switches or adds the chain later, when an action needs it.
 */
export function connectStartChain<T extends { chainId: number }>(chains: readonly T[]): T {
  return chains.find((c) => c.chainId === 1) ?? chains[0]!;
}

/**
 * Parameters for wallet_addEthereumChain. They use the chain's own public RPC from the registry, not the app's
 * /api proxy, so the wallet talks to the chain directly and never sends its traffic through nullpools.com.
 */
export function walletAddChainParams(chainId: number) {
  const entry = (registry as RegistryEntry[]).find((c) => c.chainId === chainId);
  if (!entry) return null;
  return {
    chainId: `0x${chainId.toString(16)}`,
    chainName: entry.name,
    nativeCurrency: { name: entry.native.name, symbol: entry.native.symbol, decimals: 18 },
    rpcUrls: [entry.rpc],
    ...(entry.explorer ? { blockExplorerUrls: [entry.explorer] } : {}),
  };
}

/** Network descriptor in the shape @reown/appkit expects. */
export function appKitNetworkFor(info: EvmChainInfo) {
  const chain = viemChainFor(info);
  return {
    id: info.chainId,
    caipNetworkId: `eip155:${info.chainId}` as const,
    chainNamespace: 'eip155' as const,
    name: info.name,
    nativeCurrency: chain.nativeCurrency,
    rpcUrls: chain.rpcUrls,
    ...(chain.blockExplorers ? { blockExplorers: chain.blockExplorers } : {}),
  };
}

export const explorerTxUrl = (info: EvmChainInfo, hash: string): string | null =>
  info.explorerUrl ? `${info.explorerUrl}/tx/${hash}` : null;

/** The Starknet ledger: where signed orders are posted for relayers. It holds no funds. */
const envLedger = import.meta.env?.VITE_LEDGER_ADDRESS as string | undefined;
export const starknetLedger = {
  name: 'Starknet',
  logo: '/chains/starknet.svg',
  /** Deployed ledger contract; unset until it is deployed. */
  address: envLedger && /^0x[0-9a-fA-F]{1,64}$/.test(envLedger) ? envLedger : undefined,
  explorerUrl: 'https://voyager.online',
} as const;
