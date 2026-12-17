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

/** Token pairs of markets created on this vault, found from MarketCreated logs. Scans backwards in chunks. */
export async function listMarketPairs(
  pub: PublicClient, vault: Address, opts: { fromBlock?: bigint; chunk?: bigint; maxChunks?: number } = {},
): Promise<[Address, Address][]> {
  const latest = await pub.getBlockNumber();
  const chunk = opts.chunk ?? 20_000n;
  const maxChunks = opts.maxChunks ?? 25;
  const floor = opts.fromBlock ?? 0n;
  const out = new Map<string, [Address, Address]>();
  let to = latest;
  for (let i = 0; i < maxChunks && to >= floor; i++) {
    const from = to - chunk + 1n > floor ? to - chunk + 1n : floor;
    const logs = await pub.getContractEvents({ address: vault, abi: vaultAbi, eventName: 'MarketCreated', fromBlock: from, toBlock: to });
    for (const l of logs) {
      const { token0, token1 } = l.args;
      if (token0 && token1) out.set(`${token0}:${token1}`.toLowerCase(), [getAddress(token0), getAddress(token1)]);
    }
    if (from === floor) break;
    to = from - 1n;
  }
  return [...out.values()];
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
