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
}

export async function postOrder(body: Record<string, unknown>, f: typeof fetch = fetch): Promise<FeedOrder> {
  return json(await f(`${API}/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
}

export async function listOrders(chainId: number, vault: Address, account: Hex, f: typeof fetch = fetch): Promise<FeedOrder[]> {
  const res = await json<{ orders: FeedOrder[] }>(await f(`${API}/orders?chainId=${chainId}&vault=${vault}&limit=200`));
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
