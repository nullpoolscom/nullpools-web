import { getAddress, type Address, type Hex, type PublicClient } from 'viem';
import { poolIdFor } from '../mldsa/orders';
import { vaultAbi } from './abi';

const ZERO_ID: Hex = `0x${'00'.repeat(32)}`;

export const POOL_FEE_BPS = 100n; // 1% of the gross output
export const CREATOR_SHARE_PCT = 10n; // of the fee
export const TREASURY_SHARE_PCT = 20n;
export const LP_SHARE_PCT = 70n; // stays in the pool
export const MINIMUM_LIQUIDITY = 1000n;

export interface Pool {
  id: Hex;
  token0: Address;
  token1: Address;
  reserve0: bigint;
  reserve1: bigint;
  totalShares: bigint;
  owed0: bigint;
  owed1: bigint;
  creator: Hex;
}

const ceilDiv = (a: bigint, b: bigint): bigint => (a === 0n ? 0n : (a - 1n) / b + 1n);

export function sqrt(x: bigint): bigint {
  if (x === 0n) return 0n;
  let z = x;
  let y = x / 2n + 1n;
  while (y < z) { z = y; y = (x / y + y) / 2n; }
  return z;
}

export const sortTokens = (a: Address, b: Address): [Address, Address] => (a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a]);

/** Reads one pool. Returns null when nobody has created a market for this pair. */
export async function readPool(pub: PublicClient, vault: Address, a: Address, b: Address): Promise<Pool | null> {
  const [token0, token1] = sortTokens(a, b);
  const id = poolIdFor(token0, token1);
  const r = await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'pools', args: [id] });
  if (r[5] === ZERO_ID) return null;
  return { id, token0: getAddress(token0), token1: getAddress(token1), reserve0: r[0], reserve1: r[1], totalShares: r[2], owed0: r[3], owed1: r[4], creator: r[5] };
}

export async function readShares(pub: PublicClient, vault: Address, id: Hex, account: Hex): Promise<bigint> {
  return pub.readContract({ address: vault, abi: vaultAbi, functionName: 'sharesOf', args: [id, account] });
}

export interface MarketScan {
  pairs: [Address, Address][];
  /** Block ranges the RPC refused even in small pieces. Markets created in them are not in `pairs`. */
  failed: number;
}

/**
 * Token pairs of markets created on this vault, found from MarketCreated logs, newest blocks first. Public RPCs cap how many
 * blocks one log request may cover, so a refused range is split in half and tried again, and a range that still fails is
 * counted instead of losing everything that did load.
 */
export async function scanMarketPairs(
  pub: PublicClient, vault: Address, opts: { fromBlock?: bigint; chunk?: bigint; maxChunks?: number; concurrency?: number; minChunk?: bigint } = {},
): Promise<MarketScan> {
  const latest = await pub.getBlockNumber();
  const chunk = opts.chunk ?? 20_000n;
  const maxChunks = opts.maxChunks ?? 25;
  const floor = opts.fromBlock ?? 0n;
  const minChunk = opts.minChunk ?? 1_000n;
  const out = new Map<string, [Address, Address]>();
  let failed = 0;
  let lastError: unknown;

  const ranges: [bigint, bigint][] = [];
  for (let to = latest, i = 0; i < maxChunks && to >= floor; i++) {
    const from = to - chunk + 1n > floor ? to - chunk + 1n : floor;
    ranges.push([from, to]);
    if (from === floor) break;
    to = from - 1n;
  }

  const read = async (from: bigint, to: bigint): Promise<void> => {
    try {
      const logs = await pub.getContractEvents({ address: vault, abi: vaultAbi, eventName: 'MarketCreated', fromBlock: from, toBlock: to });
      for (const l of logs) {
        const { token0, token1 } = l.args;
        if (token0 && token1) out.set(`${token0}:${token1}`.toLowerCase(), [getAddress(token0), getAddress(token1)]);
      }
    } catch (e) {
      lastError = e;
      if (to - from + 1n <= minChunk) { failed += 1; return; }
      const mid = from + (to - from) / 2n;
      await read(from, mid);
      await read(mid + 1n, to);
    }
  };

  let next = 0;
  const worker = async () => { while (next < ranges.length) { const [f, t] = ranges[next++]!; await read(f, t); } };
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 5, ranges.length) }, worker));
  if (failed > 0 && out.size === 0 && failed >= ranges.length) throw lastError instanceof Error ? lastError : new Error('Could not read market logs.');
  return { pairs: [...out.values()], failed };
}

export async function listMarketPairs(pub: PublicClient, vault: Address, opts: { fromBlock?: bigint; chunk?: bigint; maxChunks?: number } = {}): Promise<[Address, Address][]> {
  return (await scanMarketPairs(pub, vault, opts)).pairs;
}

export interface SwapQuote {
  gross: bigint;
  fee: bigint;
  creatorFee: bigint;
  treasuryFee: bigint;
  lpFee: bigint;
  /** What the account receives. */
  net: bigint;
  /** Price impact in basis points versus the pool's spot price (before fee). */
  impactBps: bigint;
}

/** Mirrors NullpoolsVault.swapPool exactly (integer math, fee rounded up, taken from the output). */
export function quotePoolSwap(reserveIn: bigint, reserveOut: bigint, amountIn: bigint): SwapQuote {
  if (reserveIn <= 0n || reserveOut <= 0n || amountIn <= 0n) return { gross: 0n, fee: 0n, creatorFee: 0n, treasuryFee: 0n, lpFee: 0n, net: 0n, impactBps: 0n };
  const gross = (reserveOut * amountIn) / (reserveIn + amountIn);
  const fee = ceilDiv(gross * POOL_FEE_BPS, 10_000n);
  const creatorFee = (fee * CREATOR_SHARE_PCT) / 100n;
  const treasuryFee = (fee * TREASURY_SHARE_PCT) / 100n;
  const lpFee = fee - creatorFee - treasuryFee;
  const spot = (reserveOut * amountIn) / reserveIn; // output at the spot price, no impact
  const impactBps = spot > 0n ? ((spot - gross) * 10_000n) / spot : 0n;
  return { gross, fee, creatorFee, treasuryFee, lpFee, net: gross - fee, impactBps };
}

export function swapQuoteFor(pool: Pool, tokenIn: Address, amountIn: bigint): SwapQuote {
  const zeroForOne = tokenIn.toLowerCase() === pool.token0.toLowerCase();
  return quotePoolSwap(zeroForOne ? pool.reserve0 : pool.reserve1, zeroForOne ? pool.reserve1 : pool.reserve0, amountIn);
}

export const minWithSlippage = (amount: bigint, slippageBps: number): bigint => (amount * BigInt(10_000 - slippageBps)) / 10_000n;

/** Shares and amounts used when adding liquidity at the current ratio (amounts rounded up, like the vault). */
export function quoteAddLiquidity(pool: Pool, amount0Max: bigint, amount1Max: bigint): { shares: bigint; used0: bigint; used1: bigint } {
  if (pool.reserve0 === 0n || pool.reserve1 === 0n || pool.totalShares === 0n) return { shares: 0n, used0: 0n, used1: 0n };
  const s0 = (amount0Max * pool.totalShares) / pool.reserve0;
  const s1 = (amount1Max * pool.totalShares) / pool.reserve1;
  const shares = s0 < s1 ? s0 : s1;
  return {
    shares,
    used0: ceilDiv(shares * pool.reserve0, pool.totalShares),
    used1: ceilDiv(shares * pool.reserve1, pool.totalShares),
  };
}

export function quoteRemoveLiquidity(pool: Pool, shares: bigint): { out0: bigint; out1: bigint } {
  if (pool.totalShares === 0n) return { out0: 0n, out1: 0n };
  return { out0: (shares * pool.reserve0) / pool.totalShares, out1: (shares * pool.reserve1) / pool.totalShares };
}

export const initialShares = (amount0: bigint, amount1: bigint): bigint => sqrt(amount0 * amount1);

/** Price of one unit of the other token, as a plain number for display only. */
export function spotPrice(pool: Pool, dec0: number, dec1: number): number {
  if (pool.reserve0 === 0n) return 0;
  return (Number(pool.reserve1) / 10 ** dec1) / (Number(pool.reserve0) / 10 ** dec0);
}
