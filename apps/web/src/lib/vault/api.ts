import type { Address, Hex } from 'viem';
import { AGGREGATOR_NATIVE, NATIVE_TOKEN } from './abi';

const API = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '/api';

async function json<T>(res: Response): Promise<T> {
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = typeof (body as { error?: unknown })?.error === 'string' ? (body as { error: string }).error : `Request failed (${res.status}).`;
    throw new Error(message);
  }
  return body as T;
}

export interface FeedOrder {
  id: Hex;
  kind: 'withdraw' | 'swap' | 'poolSwap' | 'createMarket' | 'addLiquidity' | 'removeLiquidity' | 'claimFees';
  chainId: number;
  vault: Address;
  account: Hex;
  order: Record<string, string>;
  relayerFee: string;
  deadline: number;
  createdAt: number;
  reportedTx: Hex | null;
  /** open until it is executed, cancelled or past its deadline. Older API versions leave it out: open. */
  status?: 'open' | 'executed' | 'cancelled';
  settledAt?: number | null;
  /** where the API first saw it: posted to it, or read from the Starknet ledger */
  source?: 'api' | 'ledger';
}

/** An order as the relayer feed serves it, with everything a relayer needs to submit it. */
export interface RelayableOrder extends FeedOrder {
  publicKey: Hex;
  signature: Hex;
  route: { target: Address; data: Hex } | null;
}

const ordersUrl = (chainId: number | undefined, vault: Address | undefined, extra: string) =>
  `${API}/orders?${[chainId !== undefined ? `chainId=${chainId}` : '', vault ? `vault=${vault}` : '', extra].filter(Boolean).join('&')}`;

/** Every open order on a chain's vault, whoever signed it, or on every chain when none is given. Most profitable first. */
export async function listAllOrders(chainId: number | undefined, vault: Address | undefined, f: typeof fetch = fetch): Promise<RelayableOrder[]> {
  const res = await json<{ orders: RelayableOrder[] }>(await f(ordersUrl(chainId, vault, 'limit=200')));
  return res.orders;
}

/** Orders the vault has already executed, newest first, as the API keeps them for a week. All chains when none is given. */
export async function listOrderHistory(chainId: number | undefined, vault: Address | undefined, f: typeof fetch = fetch): Promise<RelayableOrder[]> {
  const res = await json<{ orders: RelayableOrder[] }>(await f(ordersUrl(chainId, vault, 'status=executed&limit=50')));
  return res.orders;
}

/** Tells the feed which transaction executed an order, so the signer sees it as done. A failure here changes nothing on chain. */
export async function reportOrderTx(id: Hex, txHash: Hex, f: typeof fetch = fetch): Promise<void> {
  await f(`${API}/orders/${id}/tx`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash }) }).catch(() => undefined);
}

/** A market of the shared vault as the API lists it. Pool sizes are not part of it. */
export interface IndexedMarket {
  chainId: number;
  poolId: Hex;
  vault: Address;
  token0: Address;
  token1: Address;
  symbol0: string;
  name0: string;
  decimals0: number;
  symbol1: string;
  name1: string;
  decimals1: number;
  creator: Hex;
  createdBlock: number;
  createdTx: Hex;
  createdAt: number;
  updatedAt: number;
}

/** Every market the API has indexed, on one chain or on all of them. No chain RPC is read for this. */
export async function listIndexedMarkets(chainId?: number, f: typeof fetch = fetch): Promise<IndexedMarket[]> {
  const res = await json<{ markets: IndexedMarket[] }>(await f(`${API}/markets${chainId === undefined ? '' : `?chainId=${chainId}`}`));
  return res.markets;
}

/** Tells the API about a market creation transaction so the market is listed at once. The API checks the chain itself. */
export async function reportMarketTx(chainId: number, txHash: Hex, f: typeof fetch = fetch): Promise<void> {
  await f(`${API}/markets/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chainId, txHash }) }).catch(() => undefined);
  try { window.dispatchEvent(new Event('np-markets-changed')); } catch { /* not in a browser */ }
}

/** The numbers on the landing page. The API keeps them in its database and refreshes them on a timer. */
export interface LandingStats { tvlUsd: number; pools: number; feed: number; relayed: number; posted: number }

export async function fetchStats(f: typeof fetch = fetch): Promise<LandingStats> {
  return json<LandingStats>(await f(`${API}/stats`));
}

export async function postOrder(body: Record<string, unknown>, f: typeof fetch = fetch): Promise<FeedOrder> {
  return json(await f(`${API}/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
}

export async function listOrders(chainId: number, vault: Address, account: Hex, f: typeof fetch = fetch): Promise<FeedOrder[]> {
  const res = await json<{ orders: FeedOrder[] }>(await f(`${API}/orders?chainId=${chainId}&vault=${vault}&status=all&limit=200`));
  return res.orders.filter((o) => o.account.toLowerCase() === account.toLowerCase());
}

export interface SwapQuote {
  target: Address;
  data: Hex;
  amountOut: bigint;
  minOut: bigint;
  value: bigint;
}

const toAggregator = (t: Address) => (t.toLowerCase() === NATIVE_TOKEN ? AGGREGATOR_NATIVE : t);

/**
 * Asks the quote service for a route whose taker and recipient are the vault's executor, so the output
 * lands where the vault can sweep and credit it. Validates the answer against what was asked.
 */
export async function requestSwapQuote(
  p: { chainId: number; tokenIn: Address; tokenOut: Address; amountIn: bigint; executor: Address; slippageBps: number },
  f: typeof fetch = fetch,
): Promise<SwapQuote> {
  const sellToken = toAggregator(p.tokenIn);
  const buyToken = toAggregator(p.tokenOut);
  const q = await json<{
    chainId: number; sellToken: string; buyToken: string; sellAmount: string; buyAmount: string;
    transaction: { to: string; data: string; value: string };
  }>(
    await f(`${API}/kyber/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sellToken, buyToken, sellAmount: p.amountIn.toString(), taker: p.executor, slippageBps: p.slippageBps, chainId: p.chainId }),
    }),
  );
  const native = p.tokenIn.toLowerCase() === NATIVE_TOKEN;
  if (
    q.chainId !== p.chainId ||
    q.sellToken.toLowerCase() !== sellToken.toLowerCase() ||
    q.buyToken.toLowerCase() !== buyToken.toLowerCase() ||
    BigInt(q.sellAmount) !== p.amountIn ||
    !/^0x[0-9a-fA-F]{40}$/.test(q.transaction.to) ||
    !/^0x([0-9a-fA-F]{2})*$/.test(q.transaction.data) ||
    BigInt(q.transaction.value) !== (native ? p.amountIn : 0n)
  ) {
    throw new Error('The quote does not match the swap you asked for. Try again.');
  }
  const amountOut = BigInt(q.buyAmount);
  const minOut = (amountOut * BigInt(10_000 - p.slippageBps)) / 10_000n;
  if (minOut <= 0n) throw new Error('The quoted output is too small.');
  return { target: q.transaction.to as Address, data: q.transaction.data as Hex, amountOut, minOut, value: BigInt(q.transaction.value) };
}
