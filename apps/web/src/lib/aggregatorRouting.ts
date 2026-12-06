import type { Address, Hex } from 'viem';
import {
  NATIVE_CURRENCY_ADDRESS,
  protocolAddresses,
  publicClient,
  ROBINHOOD_CHAIN_ID,
  routerAbi,
} from './nullpoolsProtocol';

const NATIVE_PROVIDER_SENTINEL = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

type RecordValue = Record<string, unknown>;

export type ExternalProvider = 'KyberSwap' | 'Matcha (0x API)';

export type ExternalRouteQuote = {
  provider: ExternalProvider;
  routeId: Hex;
  routeCall: Hex;
  routeValue: bigint;
  amountIn: bigint;
  amountOut: bigint;
  router: Address;
  spender: Address;
  gasEstimate?: bigint;
};

function asRecord(value: unknown): RecordValue | undefined {
  return typeof value === 'object' && value !== null ? value as RecordValue : undefined;
}

function asPositiveBigInt(value: unknown): bigint | undefined {
  if (typeof value !== 'string' || !/^[1-9]\d{0,77}$/.test(value)) return undefined;
  try {
    return BigInt(value);
  } catch {
    return undefined;
  }
}

export async function requestExternalRouteQuote({
  provider,
  tokenIn,
  tokenOut,
  amountIn,
  routerAddress,
  slippageBps = 50,
}: {
  provider: ExternalProvider;
  tokenIn: Address;
  tokenOut: Address;
  amountIn: bigint;
  routerAddress: Address;
  slippageBps?: number;
}): Promise<ExternalRouteQuote | undefined> {
  if (!protocolAddresses.router || protocolAddresses.router.toLowerCase() !== routerAddress.toLowerCase()) {
    throw new Error('The configured Nullpools router is unavailable.');
  }

  const routeId = provider === 'KyberSwap'
    ? await publicClient.readContract({
      address: routerAddress,
      abi: routerAbi,
      functionName: 'KYBER_ROUTE_ID',
    })
    : await publicClient.readContract({
      address: routerAddress,
      abi: routerAbi,
      functionName: 'MATCHA_ROUTE_ID',
    });
  const configuredRoute = await publicClient.readContract({
    address: routerAddress,
    abi: routerAbi,
    functionName: 'externalRoutes',
    args: [routeId],
  });
  const [configuredRouter, configuredSpender, isConfigured] = configuredRoute;
  if (!isConfigured) {
    throw new Error(`${provider} is not configured in the onchain route allowlist.`);
  }

  const sellToken = tokenIn.toLowerCase() === NATIVE_CURRENCY_ADDRESS.toLowerCase()
    ? NATIVE_PROVIDER_SENTINEL
    : tokenIn;
  const buyToken = tokenOut.toLowerCase() === NATIVE_CURRENCY_ADDRESS.toLowerCase()
    ? NATIVE_PROVIDER_SENTINEL
    : tokenOut;
  const endpoint = provider === 'KyberSwap' ? '/api/kyber/quote' : '/api/zero-x/quote';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      sellToken,
      buyToken,
      sellAmount: amountIn.toString(),
      taker: routerAddress,
      slippageBps,
    }),
    signal: AbortSignal.timeout(18_000),
  });
  const payload = asRecord(await response.json().catch(() => null));
  if (!response.ok) {
    const errorMessage = payload && typeof payload.error === 'string'
      ? payload.error
      : `${provider} could not return an executable quote.`;
    throw new Error(errorMessage);
  }

  const transaction = asRecord(payload?.transaction);
  const quotedInput = asPositiveBigInt(payload?.sellAmount);
  const quotedOutput = asPositiveBigInt(payload?.buyAmount);
  const routeValue = typeof transaction?.value === 'string' && /^\d{1,78}$/.test(transaction.value)
    ? BigInt(transaction.value)
    : undefined;
  if (
    Number(payload?.chainId) !== ROBINHOOD_CHAIN_ID
    || typeof payload?.sellToken !== 'string'
    || payload.sellToken.toLowerCase() !== sellToken.toLowerCase()
    || typeof payload?.buyToken !== 'string'
    || payload.buyToken.toLowerCase() !== buyToken.toLowerCase()
    || quotedInput !== amountIn
    || quotedOutput === undefined
    || typeof transaction?.to !== 'string'
    || transaction.to.toLowerCase() !== configuredRouter.toLowerCase()
    || typeof payload?.allowanceTarget !== 'string'
    || payload.allowanceTarget.toLowerCase() !== configuredSpender.toLowerCase()
    || typeof transaction?.data !== 'string'
    || !/^0x(?:[a-fA-F0-9]{2})*$/.test(transaction.data)
    || routeValue === undefined
    || (tokenIn.toLowerCase() === NATIVE_CURRENCY_ADDRESS.toLowerCase()
      ? routeValue !== amountIn
      : routeValue !== 0n)
  ) {
    throw new Error(`${provider} returned a quote that does not match the configured chain, route, or input.`);
  }

  const gasEstimate = asPositiveBigInt(transaction.gas);
  const protocolFee = quotedOutput / 100n + (quotedOutput % 100n === 0n ? 0n : 1n);
  const netAmountOut = quotedOutput - protocolFee;
  if (netAmountOut <= 0n) {
    throw new Error(`${provider} returned too little output to cover the 1% protocol fee.`);
  }
  return {
    provider,
    routeId,
    routeCall: transaction.data as Hex,
    routeValue,
    amountIn,
    amountOut: netAmountOut,
    router: configuredRouter,
    spender: configuredSpender,
    gasEstimate,
  };
}
