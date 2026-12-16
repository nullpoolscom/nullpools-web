import type { Address } from 'viem';

/**
 * EVM chains for the shared ownerless vault. Phase 1 is EVM only.
 * Public RPC endpoints only (see project RPC rule). Entries with `rpcUrl: null`
 * have no verified public endpoint yet and cannot be checked from the browser.
 */
export interface EvmChainInfo {
  id: string;
  name: string;
  chainId: number;
  nativeSymbol: string;
  rpcUrl: string | null;
  explorerUrl: string | null;
  /** Layer-2 style chains pay an extra L1 data fee for the ~3.7 KB ML-DSA calldata. */
  l2: boolean;
  /** Vault address once deployed (same CREATE2 address on every chain). */
  vault?: Address;
}

export const activeEvmChains: readonly EvmChainInfo[] = [
  {
    id: 'robinhood',
    name: 'Robinhood Chain',
    chainId: 4663,
    nativeSymbol: 'ETH',
    rpcUrl: '/api/robinhood-rpc',
    explorerUrl: 'https://robinhoodchain.blockscout.com',
    l2: true,
  },
  {
    id: 'ethereum',
    name: 'Ethereum',
    chainId: 1,
    nativeSymbol: 'ETH',
    rpcUrl: 'https://ethereum-rpc.publicnode.com',
    explorerUrl: 'https://etherscan.io',
    l2: false,
  },
  {
    id: 'hyperevm',
    name: 'HyperEVM',
    chainId: 999,
    nativeSymbol: 'HYPE',
    rpcUrl: 'https://rpc.hyperliquid.xyz/evm',
    explorerUrl: 'https://hyperevmscan.io',
    l2: false,
  },
  {
    id: 'elysium',
    name: 'Elysium',
    chainId: 99901,
    nativeSymbol: 'HYPE',
    // Mainnet chain id is confirmed by several indexers, but no official public RPC URL
    // was found. Set VITE_ELYSIUM_RPC_URL once the endpoint is verified.
    rpcUrl: (import.meta.env.VITE_ELYSIUM_RPC_URL as string | undefined) || null,
    explorerUrl: null,
    l2: true,
  },
  {
    id: 'bnb',
    name: 'BNB Chain',
    chainId: 56,
    nativeSymbol: 'BNB',
    rpcUrl: 'https://bsc-rpc.publicnode.com',
    explorerUrl: 'https://bscscan.com',
    l2: false,
  },
  {
    id: 'base',
    name: 'Base',
    chainId: 8453,
    nativeSymbol: 'ETH',
    rpcUrl: 'https://base-rpc.publicnode.com',
    explorerUrl: 'https://basescan.org',
    l2: true,
  },
  {
    id: 'polygon',
    name: 'Polygon',
    chainId: 137,
    nativeSymbol: 'POL',
    rpcUrl: 'https://polygon-bor-rpc.publicnode.com',
    explorerUrl: 'https://polygonscan.com',
    l2: false,
  },
];
