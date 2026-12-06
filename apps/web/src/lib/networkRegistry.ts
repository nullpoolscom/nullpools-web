import type { Address } from 'viem';
import {
  contractsConfigured,
  crossChainSettlementBlocker,
  crossChainSettlementEnabled,
  protocolAddresses,
  ROBINHOOD_CHAIN_ID,
  ROBINHOOD_RPC_URL,
} from './nullpoolsProtocol';

export type NetworkId = 'robinhood' | 'ethereum' | 'solana' | 'bnb' | 'base';
export type NetworkAvailability = 'primary' | 'coming-soon';
export type NetworkType = 'evm' | 'solana';

export interface GateNetworkItem {
  id: NetworkId;
  name: string;
  status: NetworkAvailability;
  statusLabel: string;
  detail: string;
  destination: string;
  networkLabel?: string;
}

export interface NetworkRegistryEntry extends GateNetworkItem {
  networkType: NetworkType;
  intendedSubdomain: string;
  hostRoutingConfigured: boolean;
  expectedNetwork: { namespace: 'eip155'; chainId: number } | { namespace: 'solana'; cluster: 'mainnet-beta' };
  walletConnector: {
    type: 'reown-appkit-eip155' | 'solana-wallet';
    configured: boolean;
  };
  rpc: {
    url: string | null;
    configured: boolean;
  };
  assetRegistry: {
    source: 'Nullpools Market Registry' | null;
    address: Address | undefined;
    configured: boolean;
  };
  contracts: {
    factory: Address | undefined;
    router: Address | undefined;
    marketRegistry: Address | undefined;
    feeDistributor: Address | undefined;
    mainVault: null;
    configured: boolean;
  };
  routing: {
    adapters: readonly string[];
    executionEnabled: boolean;
  };
  settlement: {
    type: 'robinhood-to-starknet' | null;
    enabled: boolean;
    blocker: string | null;
  };
  features: {
    poolDiscovery: boolean;
    poolCreation: boolean;
    liquidity: boolean;
    quoteRead: boolean;
    tradeExecution: boolean;
    shield: boolean;
    unshield: boolean;
    activity: boolean;
  };
}

const noFeatures: NetworkRegistryEntry['features'] = {
  poolDiscovery: false,
  poolCreation: false,
  liquidity: false,
  quoteRead: false,
  tradeExecution: false,
  shield: false,
  unshield: false,
  activity: false,
};

const robinhood: NetworkRegistryEntry = {
  id: 'robinhood',
  name: 'Robinhood Chain',
  status: 'primary',
  statusLabel: 'Primary network',
  detail: contractsConfigured
    ? 'Primary exchange network. Actions remain limited to the contract capabilities that are configured and verified.'
    : 'Primary exchange network. On-chain actions remain unavailable until the required Nullpools contracts and settlement are verified.',
  destination: '/exchange/robinhood',
  networkLabel: `Chain ID ${ROBINHOOD_CHAIN_ID}`,
  networkType: 'evm',
  intendedSubdomain: 'robinhood.nullpools.com',
  hostRoutingConfigured: false,
  expectedNetwork: { namespace: 'eip155', chainId: ROBINHOOD_CHAIN_ID },
  walletConnector: { type: 'reown-appkit-eip155', configured: true },
  rpc: { url: ROBINHOOD_RPC_URL, configured: true },
  assetRegistry: {
    source: protocolAddresses.registry ? 'Nullpools Market Registry' : null,
    address: protocolAddresses.registry,
    configured: Boolean(protocolAddresses.registry),
  },
  contracts: {
    factory: protocolAddresses.factory,
    router: protocolAddresses.router,
    marketRegistry: protocolAddresses.registry,
    feeDistributor: protocolAddresses.feeDistributor,
    mainVault: null,
    configured: contractsConfigured,
  },
  routing: {
    adapters: ['Nullpools Pools', 'KyberSwap', 'Matcha (0x API)'],
    executionEnabled: crossChainSettlementEnabled,
  },
  settlement: {
    type: 'robinhood-to-starknet',
    enabled: crossChainSettlementEnabled,
    blocker: crossChainSettlementEnabled ? null : crossChainSettlementBlocker,
  },
  features: {
    poolDiscovery: Boolean(protocolAddresses.registry),
    poolCreation: contractsConfigured,
    liquidity: contractsConfigured,
    quoteRead: Boolean(protocolAddresses.registry),
    tradeExecution: crossChainSettlementEnabled,
    shield: false,
    unshield: false,
    activity: Boolean(protocolAddresses.registry),
  },
};

function comingSoonNetwork(
  details: Pick<NetworkRegistryEntry, 'id' | 'name' | 'networkLabel'>,
  options: {
    networkType: NetworkType;
    expectedNetwork: NetworkRegistryEntry['expectedNetwork'];
    intendedSubdomain: string;
    walletConnector: NetworkRegistryEntry['walletConnector']['type'];
  },
): NetworkRegistryEntry {
  return {
    ...details,
    status: 'coming-soon',
    statusLabel: 'Coming Soon',
    detail: 'This network has no verified Nullpools contracts or transaction integration yet. All transactions are unavailable.',
    destination: `/exchange/${details.id}`,
    intendedSubdomain: options.intendedSubdomain,
    hostRoutingConfigured: false,
    networkType: options.networkType,
    expectedNetwork: options.expectedNetwork,
    walletConnector: { type: options.walletConnector, configured: false },
    rpc: { url: null, configured: false },
    assetRegistry: { source: null, address: undefined, configured: false },
    contracts: {
      factory: undefined,
      router: undefined,
      marketRegistry: undefined,
      feeDistributor: undefined,
      mainVault: null,
      configured: false,
    },
    routing: { adapters: [], executionEnabled: false },
    settlement: { type: null, enabled: false, blocker: null },
    features: noFeatures,
  };
}

export const networkRegistry: readonly NetworkRegistryEntry[] = [
  robinhood,
  comingSoonNetwork(
    {
      id: 'ethereum',
      name: 'Ethereum',
      networkLabel: 'EVM network',
    },
    {
      networkType: 'evm',
      expectedNetwork: { namespace: 'eip155', chainId: 1 },
      intendedSubdomain: 'ethereum.nullpools.com',
      walletConnector: 'reown-appkit-eip155',
    },
  ),
  comingSoonNetwork(
    {
      id: 'solana',
      name: 'Solana',
      networkLabel: 'Solana mainnet-beta',
    },
    {
      networkType: 'solana',
      expectedNetwork: { namespace: 'solana', cluster: 'mainnet-beta' },
      intendedSubdomain: 'solana.nullpools.com',
      walletConnector: 'solana-wallet',
    },
  ),
  comingSoonNetwork(
    {
      id: 'bnb',
      name: 'BNB Chain',
      networkLabel: 'EVM network',
    },
    {
      networkType: 'evm',
      expectedNetwork: { namespace: 'eip155', chainId: 56 },
      intendedSubdomain: 'bnb.nullpools.com',
      walletConnector: 'reown-appkit-eip155',
    },
  ),
  comingSoonNetwork(
    {
      id: 'base',
      name: 'Base',
      networkLabel: 'EVM network',
    },
    {
      networkType: 'evm',
      expectedNetwork: { namespace: 'eip155', chainId: 8453 },
      intendedSubdomain: 'base.nullpools.com',
      walletConnector: 'reown-appkit-eip155',
    },
  ),
];

export const getNetworkById = (id: string | undefined) =>
  networkRegistry.find((network) => network.id === id);

export const comingSoonNetworks = networkRegistry.filter((network) => network.status === 'coming-soon');
