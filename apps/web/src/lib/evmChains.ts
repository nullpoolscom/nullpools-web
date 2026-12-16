import { getAddress, isAddress, type Address } from 'viem';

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
