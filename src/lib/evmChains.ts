import { defineChain, getAddress, isAddress, type Address, type Chain } from 'viem';

/**
 * EVM chains for the shared ownerless vault. Phase 1 is EVM only.
 * Public RPC endpoints only (see project RPC rule). Entries with `rpcUrl: null`
 * have no verified public endpoint yet and cannot be checked from the browser.
 */
export interface EvmChainInfo {
  id: string;
  name: string;
  /** Official chain logo served from /chains. */
  logo: string;
  chainId: number;
  nativeSymbol: string;
  rpcUrl: string | null;
  explorerUrl: string | null;
  /** Layer-2 style chains pay an extra L1 data fee for the ~3.7 KB ML-DSA calldata. */
  l2: boolean;
  /** Vault address once deployed (same CREATE2 address on every chain). */
  vault?: Address;
}

const baseChains: readonly EvmChainInfo[] = [
  {
    id: 'robinhood',
    name: 'Robinhood Chain',
    logo: '/chains/robinhood.svg',
    chainId: 4663,
    nativeSymbol: 'ETH',
    rpcUrl: '/api/robinhood-rpc',
    explorerUrl: 'https://robinhoodchain.blockscout.com',
    l2: true,
  },
  {
    id: 'ethereum',
    name: 'Ethereum',
    logo: '/chains/ethereum.svg',
    chainId: 1,
    nativeSymbol: 'ETH',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    explorerUrl: 'https://etherscan.io',
    l2: false,
  },
  {
    id: 'hyperevm',
    name: 'HyperEVM',
    logo: '/chains/hyperevm.svg',
    chainId: 999,
    nativeSymbol: 'HYPE',
    rpcUrl: 'https://rpc.hyperliquid.xyz/evm',
    explorerUrl: 'https://hyperevmscan.io',
    l2: false,
  },
  {
    id: 'elysium',
    name: 'Elysium',
    logo: '/chains/elysium.png',
    chainId: 99901,
    nativeSymbol: 'HYPE',
    // Public endpoint as listed in the ethereum-lists/chains registry (chain id 99901).
    // Override with VITE_ELYSIUM_RPC_URL if Kinetiq publishes a different one.
    rpcUrl: (import.meta.env?.VITE_ELYSIUM_RPC_URL as string | undefined) || 'https://rpc.elysium.kinetiq.xyz',
    explorerUrl: null,
    l2: true,
  },
  {
    id: 'bnb',
    name: 'BNB Chain',
    logo: '/chains/bnb.svg',
    chainId: 56,
    nativeSymbol: 'BNB',
    rpcUrl: 'https://bsc-rpc.publicnode.com',
    explorerUrl: 'https://bscscan.com',
    l2: false,
  },
  {
    id: 'base',
    name: 'Base',
    logo: '/chains/base.svg',
    chainId: 8453,
    nativeSymbol: 'ETH',
    rpcUrl: 'https://base-rpc.publicnode.com',
    explorerUrl: 'https://basescan.org',
    l2: true,
  },
  {
    id: 'polygon',
    name: 'Polygon',
    logo: '/chains/polygon.svg',
    chainId: 137,
    nativeSymbol: 'POL',
    rpcUrl: 'https://polygon-bor-rpc.publicnode.com',
    explorerUrl: 'https://polygonscan.com',
    l2: false,
  },
];

// The vault lives at the same CREATE2 address on every chain. Set it once it is deployed.
const envVault = import.meta.env?.VITE_VAULT_ADDRESS as string | undefined;
const vaultAddress = envVault && isAddress(envVault, { strict: false }) ? getAddress(envVault) : undefined;

export const activeEvmChains: readonly EvmChainInfo[] = baseChains.map((c) => ({ ...c, vault: vaultAddress }));

const NATIVE_NAMES: Record<string, string> = { ETH: 'Ether', HYPE: 'HYPE', BNB: 'BNB', POL: 'POL' };

function absoluteRpc(info: EvmChainInfo): string | null {
  if (!info.rpcUrl) return null;
  return typeof window !== 'undefined' ? new URL(info.rpcUrl, window.location.origin).toString() : info.rpcUrl;
}

export function viemChainFor(info: EvmChainInfo): Chain {
  const rpc = absoluteRpc(info) ?? 'http://localhost';
  return defineChain({
    id: info.chainId,
    name: info.name,
    nativeCurrency: { name: NATIVE_NAMES[info.nativeSymbol] ?? info.nativeSymbol, symbol: info.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    ...(info.explorerUrl ? { blockExplorers: { default: { name: 'Explorer', url: info.explorerUrl } } } : {}),
  });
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
