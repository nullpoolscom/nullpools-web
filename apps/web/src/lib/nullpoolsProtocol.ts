import {
  createPublicClient,
  defineChain,
  getAddress,
  http,
  isAddress,
  parseUnits,
  type Address,
  type Hex,
} from 'viem';
import { generatedMainnetConfig } from './generatedMainnetConfig';

export const ROBINHOOD_CHAIN_ID = 4663;
// Local router deposit paths are implemented, but no verified Nullpools
// deployment or STRK20 proof-backed private-credit route is configured.
export const crossChainSettlementEnabled = false;
export const crossChainSettlementBlocker =
  'Swap execution is disabled because no verified Robinhood custody vault, trusted cross-chain peers, Starknet adapter, and STRK20 private-credit route are configured.';
export const ROBINHOOD_RPC_URL = '/api/robinhood-rpc';
export const NATIVE_CURRENCY_ADDRESS = '0x0000000000000000000000000000000000000000' as Address;
export const QUOTER_ADDRESS = getAddress('0x8Dc178eFB8111BB0973Dd9d722ebeFF267c98F94');
export const POSITION_MANAGER_ADDRESS = getAddress('0x58daec3116aae6D93017bAAea7749052E8a04fA7');
export const PERMIT2_ADDRESS = getAddress('0x000000000022D473030F116dDEE9F6B43aC78BA3');
export const STATE_VIEW_ADDRESS = getAddress('0xF3334192D15450CdD385c8B70e03f9A6bD9E673b');

export const robinhoodAppKitNetwork = {
  id: ROBINHOOD_CHAIN_ID,
  caipNetworkId: 'eip155:4663',
  chainNamespace: 'eip155' as const,
  name: 'Robinhood Chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [ROBINHOOD_RPC_URL] } },
  blockExplorers: {
    default: { name: 'Blockscout', url: 'https://robinhoodchain.blockscout.com' },
  },
};

export const robinhoodChain = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: 'Robinhood Chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [ROBINHOOD_RPC_URL] } },
  blockExplorers: {
    default: { name: 'Blockscout', url: 'https://robinhoodchain.blockscout.com' },
  },
});

export const publicClient = createPublicClient({
  chain: robinhoodChain,
  transport: http(ROBINHOOD_RPC_URL),
});

function configuredAddress(value: string | null | undefined): Address | undefined {
  if (!value || !isAddress(value, { strict: false })) return undefined;
  return getAddress(value);
}

export const protocolAddresses = {
  factory: configuredAddress(import.meta.env.VITE_NULLPOOLS_FACTORY ?? generatedMainnetConfig.robinhood.factory),
  router: configuredAddress(import.meta.env.VITE_NULLPOOLS_ROUTER ?? generatedMainnetConfig.robinhood.router),
  registry: configuredAddress(import.meta.env.VITE_NULLPOOLS_MARKET_REGISTRY ?? generatedMainnetConfig.robinhood.registry),
  feeDistributor: configuredAddress(import.meta.env.VITE_NULLPOOLS_FEE_DISTRIBUTOR ?? generatedMainnetConfig.robinhood.feeDistributor),
  deploymentBlock: Number(import.meta.env.VITE_NULLPOOLS_DEPLOYMENT_BLOCK ?? generatedMainnetConfig.robinhood.deploymentBlock),
  crossChainVault: configuredAddress(import.meta.env.VITE_NULLPOOLS_CROSS_CHAIN_VAULT ?? generatedMainnetConfig.robinhood.crossChainVault),
  crossChainVaultDeploymentBlock: Number(
    import.meta.env.VITE_NULLPOOLS_CROSS_CHAIN_VAULT_DEPLOYMENT_BLOCK
      ?? import.meta.env.VITE_NULLPOOLS_DEPLOYMENT_BLOCK
      ?? generatedMainnetConfig.robinhood.deploymentBlock,
  ),
};

export const contractsConfigured = Boolean(
  protocolAddresses.factory && protocolAddresses.router && protocolAddresses.registry,
);

const poolKeyComponents = [
  { name: 'currency0', type: 'address' },
  { name: 'currency1', type: 'address' },
  { name: 'fee', type: 'uint24' },
  { name: 'tickSpacing', type: 'int24' },
  { name: 'hooks', type: 'address' },
] as const;

const marketComponents = [
  { name: 'currency0', type: 'address' },
  { name: 'currency1', type: 'address' },
  { name: 'assetId0', type: 'bytes32' },
  { name: 'assetId1', type: 'bytes32' },
  { name: 'hook', type: 'address' },
  { name: 'creator', type: 'address' },
  { name: 'poolFee', type: 'uint24' },
  { name: 'tickSpacing', type: 'int24' },
  { name: 'registeredAtBlock', type: 'uint48' },
  { name: 'active', type: 'bool' },
] as const;

export const factoryAbi = [
  {
    type: 'function',
    name: 'hook',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'createPool',
    stateMutability: 'payable',
    inputs: [
      { name: 'currencyA', type: 'address' },
      { name: 'currencyB', type: 'address' },
      { name: 'lpFee', type: 'uint24' },
      { name: 'tickSpacing', type: 'int24' },
      { name: 'sqrtPriceX96', type: 'uint160' },
    ],
    outputs: [{ name: 'poolId', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'activateMarket',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'poolId', type: 'bytes32' }],
    outputs: [],
  },
  {
    type: 'event',
    name: 'PoolInitialized',
    anonymous: false,
    inputs: [
      { name: 'poolId', type: 'bytes32', indexed: true },
      { name: 'creator', type: 'address', indexed: true },
      { name: 'currency0', type: 'address', indexed: true },
      { name: 'currency1', type: 'address', indexed: false },
      { name: 'lpFee', type: 'uint24', indexed: false },
      { name: 'tickSpacing', type: 'int24', indexed: false },
      { name: 'sqrtPriceX96', type: 'uint160', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'MarketActivated',
    anonymous: false,
    inputs: [
      { name: 'poolId', type: 'bytes32', indexed: true },
      { name: 'liquidity', type: 'uint128', indexed: false },
    ],
  },
] as const;

export const registryAbi = [
  {
    type: 'function',
    name: 'marketCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'getPoolIds',
    stateMutability: 'view',
    inputs: [
      { name: 'offset', type: 'uint256' },
      { name: 'limit', type: 'uint256' },
    ],
    outputs: [{ name: 'page', type: 'bytes32[]' }],
  },
  {
    type: 'function',
    name: 'getMarket',
    stateMutability: 'view',
    inputs: [{ name: 'poolId', type: 'bytes32' }],
    outputs: [{ name: 'market', type: 'tuple', components: marketComponents }],
  },
  {
    type: 'event',
    name: 'MarketRegistered',
    anonymous: false,
    inputs: [
      { name: 'poolId', type: 'bytes32', indexed: true },
      { name: 'creator', type: 'address', indexed: true },
      { name: 'currency0', type: 'address', indexed: true },
      { name: 'currency1', type: 'address', indexed: false },
      { name: 'assetId0', type: 'bytes32', indexed: false },
      { name: 'assetId1', type: 'bytes32', indexed: false },
      { name: 'hook', type: 'address', indexed: false },
      { name: 'poolFee', type: 'uint24', indexed: false },
      { name: 'tickSpacing', type: 'int24', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'MarketStatusChanged',
    anonymous: false,
    inputs: [
      { name: 'poolId', type: 'bytes32', indexed: true },
      { name: 'active', type: 'bool', indexed: false },
    ],
  },
] as const;

export const feeDistributorAbi = [
  {
    type: 'function',
    name: 'creatorAccrued',
    stateMutability: 'view',
    inputs: [
      { name: 'poolId', type: 'bytes32' },
      { name: 'currency', type: 'address' },
      { name: 'creator', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'claimCreator',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'poolId', type: 'bytes32' },
      { name: 'currency', type: 'address' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [{ name: 'amount', type: 'uint256' }],
  },
  {
    type: 'event',
    name: 'CreatorClaimed',
    anonymous: false,
    inputs: [
      { name: 'currency', type: 'address', indexed: true },
      { name: 'creator', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'TreasuryClaimed',
    anonymous: false,
    inputs: [
      { name: 'currency', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
  },
] as const;

export const stateViewAbi = [
  {
    type: 'function',
    name: 'getLiquidity',
    stateMutability: 'view',
    inputs: [{ name: 'poolId', type: 'bytes32' }],
    outputs: [{ name: 'liquidity', type: 'uint128' }],
  },
  {
    type: 'function',
    name: 'getSlot0',
    stateMutability: 'view',
    inputs: [{ name: 'poolId', type: 'bytes32' }],
    outputs: [
      { name: 'sqrtPriceX96', type: 'uint160' },
      { name: 'tick', type: 'int24' },
      { name: 'protocolFee', type: 'uint24' },
      { name: 'lpFee', type: 'uint24' },
    ],
  },
] as const;

export const routerAbi = [
  {
    type: 'function',
    name: 'starknetRecipientForWallet',
    stateMutability: 'view',
    inputs: [{ name: 'evmWallet', type: 'address' }],
    outputs: [{ name: 'starknetRecipient', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'registerStarknetRecipient',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'starknetRecipient', type: 'bytes32' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'depositToVault',
    stateMutability: 'payable',
    inputs: [
      { name: 'token', type: 'address' },
      { name: 'amount', type: 'uint128' },
      { name: 'assetId', type: 'bytes32' },
      { name: 'maxMessagingFee', type: 'uint256' },
    ],
    outputs: [
      { name: 'depositId', type: 'bytes32' },
      { name: 'guid', type: 'bytes32' },
    ],
  },
  {
    type: 'function',
    name: 'KYBER_ROUTE_ID',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'MATCHA_ROUTE_ID',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'externalRoutes',
    stateMutability: 'view',
    inputs: [{ name: 'routeId', type: 'bytes32' }],
    outputs: [
      { name: 'router', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'configured', type: 'bool' },
    ],
  },
  {
    type: 'function',
    name: 'configurePoolRouting',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'poolId', type: 'bytes32' },
      { name: 'internalPool', type: 'bool' },
      { name: 'kyberSwap', type: 'bool' },
      { name: 'matcha', type: 'bool' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'poolRouting',
    stateMutability: 'view',
    inputs: [{ name: 'poolId', type: 'bytes32' }],
    outputs: [
      { name: 'configured', type: 'bool' },
      { name: 'internalPool', type: 'bool' },
      { name: 'kyberSwap', type: 'bool' },
      { name: 'matcha', type: 'bool' },
    ],
  },
  {
    type: 'event',
    name: 'SwapExecuted',
    anonymous: false,
    inputs: [
      { name: 'poolId', type: 'bytes32', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'inputCurrency', type: 'address', indexed: false },
      { name: 'outputCurrency', type: 'address', indexed: false },
      { name: 'amountIn', type: 'uint256', indexed: false },
      { name: 'amountOut', type: 'uint256', indexed: false },
      { name: 'exactInput', type: 'bool', indexed: false },
    ],
  },
] as const;

export const crossChainVaultAbi = [
  {
    type: 'event',
    name: 'DepositSent',
    anonymous: false,
    inputs: [
      { name: 'depositId', type: 'bytes32', indexed: true },
      { name: 'assetId', type: 'bytes32', indexed: true },
      { name: 'starknetRecipient', type: 'bytes32', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'guid', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'AssetReleased',
    anonymous: false,
    inputs: [
      { name: 'claimId', type: 'bytes32', indexed: true },
      { name: 'assetId', type: 'bytes32', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'guid', type: 'bytes32', indexed: false },
    ],
  },
] as const;

export const shieldVaultAbi = [
  {
    type: 'function',
    name: 'packageCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint32' }],
  },
  {
    type: 'function',
    name: 'currentRoot',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'spentNullifier',
    stateMutability: 'view',
    inputs: [{ name: 'nullifier', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'nullTokenFactory',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'unshield',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'globalRoot', type: 'bytes32' },
      { name: 'packageRoot', type: 'bytes32' },
      { name: 'asset', type: 'address' },
      { name: 'grossAmount', type: 'uint256' },
      { name: 'creator', type: 'address' },
      { name: 'poolId', type: 'bytes32' },
      { name: 'recipient', type: 'address' },
      { name: 'nullifier', type: 'uint256' },
      { name: 'authorization', type: 'uint256' },
      { name: 'proof', type: 'uint256[24]' },
    ],
    outputs: [],
  },
  {
    type: 'event',
    name: 'ShieldedPackage',
    anonymous: false,
    inputs: [
      { name: 'packageRoot', type: 'bytes32', indexed: true },
      { name: 'metadataLeaf', type: 'bytes32', indexed: true },
      { name: 'leafIndex', type: 'uint32', indexed: false },
      { name: 'asset', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'poolId', type: 'bytes32', indexed: false },
      { name: 'creator', type: 'address', indexed: false },
      { name: 'globalRoot', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'PackageUnshielded',
    anonymous: false,
    inputs: [
      { name: 'nullifier', type: 'uint256', indexed: true },
      { name: 'asset', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'poolId', type: 'bytes32', indexed: false },
    ],
  },
] as const;

export const nullTokenFactoryAbi = [
  {
    type: 'function',
    name: 'tokenForAsset',
    stateMutability: 'view',
    inputs: [{ name: 'asset', type: 'address' }],
    outputs: [{ name: 'token', type: 'address' }],
  },
  {
    type: 'function',
    name: 'tokenForPackage',
    stateMutability: 'view',
    inputs: [{ name: 'packageRoot', type: 'bytes32' }],
    outputs: [{ name: 'token', type: 'address' }],
  },
  {
    type: 'event',
    name: 'PackageIdentitiesMinted',
    anonymous: false,
    inputs: [
      { name: 'packageRoot', type: 'bytes32', indexed: true },
      { name: 'asset', type: 'address', indexed: true },
      { name: 'token', type: 'address', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'PackageIdentitiesBurned',
    anonymous: false,
    inputs: [
      { name: 'packageRoot', type: 'bytes32', indexed: true },
      { name: 'asset', type: 'address', indexed: true },
      { name: 'token', type: 'address', indexed: false },
    ],
  },
] as const;

export const nullTokenAssetAbi = [
  {
    type: 'function',
    name: 'name',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    type: 'function',
    name: 'symbol',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    type: 'function',
    name: 'packageTokenId',
    stateMutability: 'view',
    inputs: [
      { name: 'packageRoot', type: 'bytes32' },
      { name: 'slot', type: 'uint8' },
    ],
    outputs: [{ name: 'tokenId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'packageHolder',
    stateMutability: 'view',
    inputs: [
      { name: 'packageRoot', type: 'bytes32' },
      { name: 'slot', type: 'uint8' },
    ],
    outputs: [{ name: 'holder', type: 'address' }],
  },
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [
      { name: 'account', type: 'address' },
      { name: 'id', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'packageBurned',
    stateMutability: 'view',
    inputs: [{ name: 'packageRoot', type: 'bytes32' }],
    outputs: [{ name: 'burned', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'packageIdentities',
    stateMutability: 'view',
    inputs: [{ name: 'packageRoot', type: 'bytes32' }],
    outputs: [
      { name: 'tokenIds', type: 'uint256[21]' },
      { name: 'holders', type: 'address[21]' },
      { name: 'balances', type: 'uint256[21]' },
    ],
  },
] as const;
export const quoterAbi = [
  {
    type: 'function',
    name: 'quoteExactInputSingle',
    stateMutability: 'nonpayable',
    inputs: [{
      name: 'params',
      type: 'tuple',
      components: [
        { name: 'poolKey', type: 'tuple', components: poolKeyComponents },
        { name: 'zeroForOne', type: 'bool' },
        { name: 'exactAmount', type: 'uint128' },
        { name: 'hookData', type: 'bytes' },
      ],
    }],
    outputs: [
      { name: 'amountOut', type: 'uint256' },
      { name: 'gasEstimate', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'quoteExactOutputSingle',
    stateMutability: 'nonpayable',
    inputs: [{
      name: 'params',
      type: 'tuple',
      components: [
        { name: 'poolKey', type: 'tuple', components: poolKeyComponents },
        { name: 'zeroForOne', type: 'bool' },
        { name: 'exactAmount', type: 'uint128' },
        { name: 'hookData', type: 'bytes' },
      ],
    }],
    outputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'gasEstimate', type: 'uint256' },
    ],
  },
] as const;

export const erc20WriteAbi = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

export const permit2Abi = [
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'user', type: 'address' },
      { name: 'token', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [
      { name: 'amount', type: 'uint160' },
      { name: 'expiration', type: 'uint48' },
      { name: 'nonce', type: 'uint48' },
    ],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'token', type: 'address' },
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint160' },
      { name: 'expiration', type: 'uint48' },
    ],
    outputs: [],
  },
] as const;

export const positionManagerAbi = [
  {
    type: 'function',
    name: 'modifyLiquidities',
    stateMutability: 'payable',
    inputs: [
      { name: 'unlockData', type: 'bytes' },
      { name: 'deadline', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'nextTokenId',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

export type PoolKey = {
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
};

export type MarketRecord = {
  currency0: Address;
  currency1: Address;
  assetId0: `0x${string}`;
  assetId1: `0x${string}`;
  hook: Address;
  creator: Address;
  poolFee: number;
  tickSpacing: number;
  registeredAtBlock: bigint | number;
  active: boolean;
};

export type MarketQuote = {
  poolId: `0x${string}`;
  poolKey: PoolKey;
  zeroForOne: boolean;
  amountIn: bigint;
  amountOut: bigint;
  gasEstimate: bigint;
};

export async function findBestDirectQuote(
  tokenIn: Address,
  tokenOut: Address,
  amount: bigint,
  mode: 'exact-input' | 'exact-output' = 'exact-input',
  selectedPoolId?: Hex,
): Promise<MarketQuote | undefined> {
  if (!protocolAddresses.registry) throw new Error('Market registry is not configured.');
  if (amount <= 0n || amount > (1n << 127n) - 1n) throw new Error('Amount is outside the supported range.');

  const count = await publicClient.readContract({
    address: protocolAddresses.registry,
    abi: registryAbi,
    functionName: 'marketCount',
  });
  if (count > 5_000n) {
    throw new Error('The registry is too large for this direct quote scan. Use a market-specific route.');
  }

  const poolIds: `0x${string}`[] = [];
  for (let offset = 0n; offset < count; offset += 100n) {
    const limit = Number(count - offset > 100n ? 100n : count - offset);
    const ids = await publicClient.readContract({
      address: protocolAddresses.registry,
      abi: registryAbi,
      functionName: 'getPoolIds',
      args: [offset, BigInt(limit)],
    });
    poolIds.push(...ids);
  }

  const matching: { poolId: `0x${string}`; poolKey: PoolKey; zeroForOne: boolean }[] = [];
  for (let offset = 0; offset < poolIds.length; offset += 20) {
    const page = poolIds.slice(offset, offset + 20);
    const markets = await Promise.all(page.map((poolId) => publicClient.readContract({
      address: protocolAddresses.registry!,
      abi: registryAbi,
      functionName: 'getMarket',
      args: [poolId],
    })));

    markets.forEach((market, index) => {
      if (selectedPoolId && page[index].toLowerCase() !== selectedPoolId.toLowerCase()) return;
      const tokenInIs0 = market.currency0.toLowerCase() === tokenIn.toLowerCase();
      const directPair = tokenInIs0
        ? market.currency1.toLowerCase() === tokenOut.toLowerCase()
        : market.currency0.toLowerCase() === tokenOut.toLowerCase();
      if (!market.active || !directPair) return;

      matching.push({
        poolId: page[index],
        poolKey: {
          currency0: market.currency0,
          currency1: market.currency1,
          fee: market.poolFee,
          tickSpacing: market.tickSpacing,
          hooks: market.hook,
        },
        zeroForOne: tokenInIs0,
      });
    });
  }

  if (matching.length === 0) return undefined;
  const quoteResults = await Promise.allSettled(matching.map(async (market) => {
    const simulation = await publicClient.simulateContract({
      address: QUOTER_ADDRESS,
      abi: quoterAbi,
      functionName: mode === 'exact-input' ? 'quoteExactInputSingle' : 'quoteExactOutputSingle',
      args: [{
        poolKey: market.poolKey,
        zeroForOne: market.zeroForOne,
        exactAmount: amount,
        hookData: '0x',
      }],
    });
    return mode === 'exact-input'
      ? { ...market, amountIn: amount, amountOut: simulation.result[0], gasEstimate: simulation.result[1] }
      : { ...market, amountIn: simulation.result[0], amountOut: amount, gasEstimate: simulation.result[1] };
  }));
  const quotes = quoteResults.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);

  if (quotes.length === 0) throw new Error('Matching active pools did not return a valid onchain quote.');
  return mode === 'exact-input'
    ? quotes.reduce((best, current) => current.amountOut > best.amountOut ? current : best)
    : quotes.reduce((best, current) => current.amountIn < best.amountIn ? current : best);
}

const Q96 = 1n << 96n;
const Q192 = 1n << 192n;
const PRECISION = 10n ** 18n;
const UINT128_MAX = (1n << 128n) - 1n;

export function calculatePriceImpactBps(
  quote: Pick<MarketQuote, 'zeroForOne' | 'amountIn' | 'amountOut'>,
  sqrtPriceX96: bigint,
  mode: 'exact-input' | 'exact-output',
): bigint | null {
  if (sqrtPriceX96 <= 0n) return null;
  const priceSquared = sqrtPriceX96 * sqrtPriceX96;
  const spotAmount = mode === 'exact-input'
    ? quote.zeroForOne
      ? (quote.amountIn * priceSquared) / Q192
      : (quote.amountIn * Q192) / priceSquared
    : quote.zeroForOne
      ? (quote.amountOut * Q192) / priceSquared
      : (quote.amountOut * priceSquared) / Q192;
  if (spotAmount <= 0n) return null;
  const actualAmount = mode === 'exact-input' ? quote.amountOut : quote.amountIn;
  return ((mode === 'exact-input' ? spotAmount - actualAmount : actualAmount - spotAmount) * 10_000n) / spotAmount;
}

function integerSqrt(value: bigint): bigint {
  if (value < 0n) throw new Error('Cannot calculate the square root of a negative value.');
  if (value < 2n) return value;
  let current = value >> 1n;
  let next = (current + value / current) >> 1n;
  while (next < current) {
    current = next;
    next = (current + value / current) >> 1n;
  }
  return current;
}

export function sqrtPriceX96FromAmounts(
  amountA: bigint,
  amountB: bigint,
  tokenA: Address,
  tokenB: Address,
): bigint {
  if (amountA <= 0n || amountB <= 0n) {
    throw new Error('Both initial deposit amounts must be greater than zero.');
  }
  if (tokenA.toLowerCase() === tokenB.toLowerCase()) {
    throw new Error('A pool requires two different token contracts.');
  }

  const tokenAIsCurrency0 = BigInt(tokenA) < BigInt(tokenB);
  const amount0 = tokenAIsCurrency0 ? amountA : amountB;
  const amount1 = tokenAIsCurrency0 ? amountB : amountA;
  const sqrtPriceX96 = integerSqrt((amount1 << 192n) / amount0);
  if (
    sqrtPriceX96 <= sqrtRatioAtTick(-887_272)
    || sqrtPriceX96 >= sqrtRatioAtTick(887_272)
    || sqrtPriceX96 >= (1n << 160n)
  ) {
    throw new Error('The deposit-implied opening price is outside the Uniswap v4 range.');
  }
  return sqrtPriceX96;
}

export function sqrtPriceX96FromTokenBPerA(
  price: string,
  tokenA: Address,
  decimalsA: number,
  tokenB: Address,
  decimalsB: number,
): bigint {
  const humanPrice = parseUnits(price, 18);
  if (humanPrice <= 0n) throw new Error('Initial price must be greater than zero.');
  const tokenAIsCurrency0 = BigInt(tokenA) < BigInt(tokenB);
  let numerator = humanPrice * 10n ** BigInt(decimalsB);
  let denominator = PRECISION * 10n ** BigInt(decimalsA);
  if (!tokenAIsCurrency0) [numerator, denominator] = [denominator, numerator];
  const sqrtPrice = integerSqrt((numerator << 192n) / denominator);
  if (sqrtPrice <= 0n || sqrtPrice >= (1n << 160n)) {
    throw new Error('Initial price is outside the supported range.');
  }
  return sqrtPrice;
}

const TICK_MULTIPLIERS = [
  0xfffcb933bd6fad37aa2d162d1a594001n,
  0xfff97272373d413259a46990580e213an,
  0xfff2e50f5f656932ef12357cf3c7fdccn,
  0xffe5caca7e10e4e61c3624eaa0941cd0n,
  0xffcb9843d60f6159c9db58835c926644n,
  0xff973b41fa98c081472e6896dfb254c0n,
  0xff2ea16466c96a3843ec78b326b52861n,
  0xfe5dee046a99a2a811c461f1969c3053n,
  0xfcbe86c7900a88aedcffc83b479aa3a4n,
  0xf987a7253ac413176f2b074cf7815e54n,
  0xf3392b0822b70005940c7a398e4b70f3n,
  0xe7159475a2c29b7443b29c7fa6e889d9n,
  0xd097f3bdfd2022b8845ad8f792aa5825n,
  0xa9f746462d870fdf8a65dc1f90e061e5n,
  0x70d869a156d2a1b890bb3df62baf32f7n,
  0x31be135f97d08fd981231505542fcfa6n,
  0x9aa508b5b7a84e1c677de54f3e99bc9n,
  0x5d6af8dedb81196699c329225ee604n,
  0x2216e584f5fa1ea926041bedfe98n,
  0x48a170391f7dc42444e8fa2n,
];

export function sqrtRatioAtTick(tick: number): bigint {
  if (!Number.isInteger(tick) || tick < -887_272 || tick > 887_272) {
    throw new Error('Tick is outside the Uniswap v4 range.');
  }
  const absTick = BigInt(Math.abs(tick));
  let ratio = (absTick & 1n) !== 0n ? TICK_MULTIPLIERS[0] : 1n << 128n;
  for (let bit = 1; bit < TICK_MULTIPLIERS.length; bit += 1) {
    if ((absTick & (1n << BigInt(bit))) !== 0n) {
      ratio = (ratio * TICK_MULTIPLIERS[bit]) >> 128n;
    }
  }
  if (tick > 0) ratio = ((1n << 256n) - 1n) / ratio;
  const shifted = ratio >> 32n;
  return (ratio & ((1n << 32n) - 1n)) === 0n ? shifted : shifted + 1n;
}

export function calculateFullRangeLiquidity(
  amount0: bigint,
  amount1: bigint,
  sqrtPriceX96: bigint,
  tickSpacing: number,
): { liquidity: bigint; tickLower: number; tickUpper: number } {
  if (amount0 <= 0n || amount1 <= 0n || tickSpacing <= 0) {
    throw new Error('Enter a positive amount for both tokens.');
  }
  const tickLower = Math.ceil(-887_272 / tickSpacing) * tickSpacing;
  const tickUpper = Math.floor(887_272 / tickSpacing) * tickSpacing;
  const sqrtLower = sqrtRatioAtTick(tickLower);
  const sqrtUpper = sqrtRatioAtTick(tickUpper);
  if (sqrtPriceX96 <= sqrtLower || sqrtPriceX96 >= sqrtUpper) {
    throw new Error('Initial price is outside the selected full-range liquidity bounds.');
  }

  const liquidity0 = (amount0 * sqrtPriceX96 * sqrtUpper) / (Q96 * (sqrtUpper - sqrtPriceX96));
  const liquidity1 = (amount1 * Q96) / (sqrtPriceX96 - sqrtLower);
  const liquidity = liquidity0 < liquidity1 ? liquidity0 : liquidity1;
  if (liquidity <= 0n || liquidity > UINT128_MAX) {
    throw new Error('Liquidity amount is outside the supported uint128 range.');
  }
  return { liquidity, tickLower, tickUpper };
}

export function parseFeeTier(value: string): { fee: number; tickSpacing: number } | undefined {
  const [fee, tickSpacing] = value.split(':').map(Number);
  if (!Number.isInteger(fee) || !Number.isInteger(tickSpacing)) return undefined;
  if (fee < 0 || fee > 1_000_000 || tickSpacing <= 0) return undefined;
  return { fee, tickSpacing };
}
