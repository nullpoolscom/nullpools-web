import {
  getAddress,
  isAddress,
  type Address,
  type Hex,
} from 'viem';
import {
  NATIVE_CURRENCY_ADDRESS,
  protocolAddresses,
  publicClient,
  registryAbi,
  ROBINHOOD_CHAIN_ID,
  stateViewAbi,
  STATE_VIEW_ADDRESS,
  type MarketRecord,
} from './nullpoolsProtocol';

export type PoolDiscoveryToken = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number | null;
  metadataVerified: boolean;
};

export type PoolDiscoveryRecord = {
  poolId: Hex;
  market: MarketRecord;
  liquidity: bigint;
  token0: PoolDiscoveryToken;
  token1: PoolDiscoveryToken;
};

export type ParsedPoolSearch =
  | { kind: 'token'; token: Address }
  | { kind: 'pair'; tokenA: Address; tokenB: Address }
  | { kind: 'pool-id'; poolId: Hex };

export type PoolSearchParseResult =
  | { ok: true; value: ParsedPoolSearch }
  | { ok: false; message: string };

const erc20MetadataAbi = [
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
] as const;

function parseAddress(value: string): Address | undefined {
  if (!isAddress(value, { strict: false })) return undefined;
  try {
    return getAddress(value);
  } catch {
    return undefined;
  }
}

export function parsePoolSearchInput(value: string): PoolSearchParseResult {
  const input = value.trim();
  if (/^0x[a-fA-F0-9]{64}$/.test(input)) {
    return { ok: true, value: { kind: 'pool-id', poolId: input.toLowerCase() as Hex } };
  }

  if (/[\/,:]/.test(input)) {
    const parts = input.split(/\s*[\/,:]\s*/);
    if (parts.length !== 2) {
      return { ok: false, message: 'Enter a pair as two Robinhood Chain token addresses separated by “/” or “,”.' };
    }
    const tokenA = parseAddress(parts[0]);
    const tokenB = parseAddress(parts[1]);
    if (!tokenA || !tokenB) {
      return { ok: false, message: 'Both pair values must be valid Robinhood Chain token addresses.' };
    }
    if (tokenA.toLowerCase() === tokenB.toLowerCase()) {
      return { ok: false, message: 'A pool pair must contain two different token addresses.' };
    }
    return { ok: true, value: { kind: 'pair', tokenA, tokenB } };
  }

  const token = parseAddress(input);
  if (token) return { ok: true, value: { kind: 'token', token } };

  return {
    ok: false,
    message: 'Paste a Robinhood Chain token address, a pair of token addresses, or a 32-byte Uniswap v4 PoolId.',
  };
}

async function readTokenMetadata(address: Address): Promise<PoolDiscoveryToken> {
  if (address.toLowerCase() === NATIVE_CURRENCY_ADDRESS.toLowerCase()) {
    return {
      address,
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18,
      metadataVerified: true,
    };
  }

  try {
    const [name, symbol, decimals] = await Promise.all([
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'name' }),
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'symbol' }),
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'decimals' }),
    ]);
    return { address, name, symbol, decimals: Number(decimals), metadataVerified: true };
  } catch {
    const shortAddress = `${address.slice(0, 6)}…${address.slice(-4)}`;
    return {
      address,
      name: `Metadata unavailable · ${shortAddress}`,
      symbol: shortAddress,
      decimals: null,
      metadataVerified: false,
    };
  }
}

export async function searchRegisteredPools(query: ParsedPoolSearch): Promise<PoolDiscoveryRecord[]> {
  if (!protocolAddresses.registry) throw new Error('The onchain pool registry is not configured.');
  const chainId = await publicClient.getChainId();
  if (chainId !== ROBINHOOD_CHAIN_ID) {
    throw new Error(`Pool discovery is connected to chain ${chainId}, not Robinhood Chain (${ROBINHOOD_CHAIN_ID}).`);
  }

  let indexedMarkets: { poolId: Hex; market: MarketRecord }[] = [];
  if (query.kind === 'pool-id') {
    const market = await publicClient.readContract({
      address: protocolAddresses.registry,
      abi: registryAbi,
      functionName: 'getMarket',
      args: [query.poolId],
    });
    if (Number(market.registeredAtBlock) > 0) indexedMarkets = [{ poolId: query.poolId, market }];
  } else {
    const count = await publicClient.readContract({
      address: protocolAddresses.registry,
      abi: registryAbi,
      functionName: 'marketCount',
    });
    if (count > 5_000n) {
      throw new Error('The registry is too large for a safe browser search. A verified pool indexer is required.');
    }

    const poolIds: Hex[] = [];
    for (let offset = 0n; offset < count; offset += 100n) {
      const limit = count - offset > 100n ? 100n : count - offset;
      const page = await publicClient.readContract({
        address: protocolAddresses.registry,
        abi: registryAbi,
        functionName: 'getPoolIds',
        args: [offset, limit],
      });
      poolIds.push(...page);
    }

    for (let offset = 0; offset < poolIds.length; offset += 20) {
      const page = poolIds.slice(offset, offset + 20);
      const markets = await Promise.all(page.map((poolId) => publicClient.readContract({
        address: protocolAddresses.registry!,
        abi: registryAbi,
        functionName: 'getMarket',
        args: [poolId],
      })));
      markets.forEach((market, index) => {
        const registered = Number(market.registeredAtBlock) > 0;
        const matches = query.kind === 'token'
          ? market.currency0.toLowerCase() === query.token.toLowerCase()
            || market.currency1.toLowerCase() === query.token.toLowerCase()
          : (
            market.currency0.toLowerCase() === query.tokenA.toLowerCase()
              && market.currency1.toLowerCase() === query.tokenB.toLowerCase()
          ) || (
            market.currency0.toLowerCase() === query.tokenB.toLowerCase()
              && market.currency1.toLowerCase() === query.tokenA.toLowerCase()
          );
        if (registered && matches) indexedMarkets.push({ poolId: page[index], market });
      });
    }
  }

  const liquidityValues = await Promise.all(indexedMarkets.map(({ poolId }) => publicClient.readContract({
    address: STATE_VIEW_ADDRESS,
    abi: stateViewAbi,
    functionName: 'getLiquidity',
    args: [poolId],
  })));
  const tokenAddresses = new Map<string, Address>();
  indexedMarkets.forEach(({ market }) => {
    tokenAddresses.set(market.currency0.toLowerCase(), market.currency0);
    tokenAddresses.set(market.currency1.toLowerCase(), market.currency1);
  });
  const metadata = new Map<string, PoolDiscoveryToken>();
  const resolvedTokens = await Promise.all([...tokenAddresses.entries()].map(async ([key, address]) => [
    key,
    await readTokenMetadata(address),
  ] as const));
  resolvedTokens.forEach(([key, token]) => metadata.set(key, token));

  return indexedMarkets.map(({ poolId, market }, index) => ({
    poolId,
    market,
    liquidity: liquidityValues[index],
    token0: metadata.get(market.currency0.toLowerCase())!,
    token1: metadata.get(market.currency1.toLowerCase())!,
  })).sort((left, right) => {
    const leftActive = left.market.active && left.liquidity > 0n;
    const rightActive = right.market.active && right.liquidity > 0n;
    if (leftActive !== rightActive) return leftActive ? -1 : 1;
    if (left.liquidity !== right.liquidity) return left.liquidity > right.liquidity ? -1 : 1;
    return left.poolId.localeCompare(right.poolId);
  });
}
