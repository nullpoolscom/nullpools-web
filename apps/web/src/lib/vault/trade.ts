import type { Address, Hex } from 'viem';
import {
  addLiquidityDigest, cancelDigest, claimFeesDigest, createMarketDigest, poolSwapDigest, removeLiquidityDigest, routeHashFor, swapDigest,
  withdrawDigest, ZERO_ADDRESS, type AddLiquidityOrder, type ClaimFeesOrder, type CreateMarketOrder, type PoolSwapOrder, type RemoveLiquidityOrder,
  type ShadowAccount,
} from '../mldsa/orders';

/** Flat relayer reward in basis points of the order amount (0.25%). The app uses it only for a token with no market price; every other order pays network gas plus 20% and 0.2% (see relayerFee.ts). The vault caps any signed fee at 1%. */
export const DEFAULT_RELAYER_FEE_BPS = 25n;
export const RELAYER_FEE_BPS = DEFAULT_RELAYER_FEE_BPS;
export const MAX_RELAYER_FEE_BPS = 100n;
const BPS = 10_000n;

export function relayerFeeFor(amount: bigint, bps: bigint = DEFAULT_RELAYER_FEE_BPS): bigint {
  if (amount <= 0n) throw new Error('Amount must be greater than zero.');
  if (bps < 0n || bps > MAX_RELAYER_FEE_BPS) throw new Error('The relayer fee cannot exceed 1%.');
  return (amount * bps + BPS - 1n) / BPS; // round up so the fee never rounds to zero for a non-zero rate
}

export function newNonce(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return bytes.reduce((acc, b) => (acc << 8n) | BigInt(b), 0n) + 1n;
}

export interface OrderContext {
  account: ShadowAccount;
  chainId: number;
  vault: Address;
  /** Seconds since epoch; defaults to now + 1 hour. */
  deadline?: bigint;
  now?: () => number;
  nonce?: bigint;
  /** Restrict execution to one relayer. Zero address means anyone. */
  relayer?: Address;
  feeBps?: bigint;
  /** Full relayer fee for an order that takes it from `amount` of `token` (network gas plus a share of the amount). Without it the flat rate in `feeBps` applies. */
  feeOf?: (token: Address, amount: bigint) => bigint;
}

/** The relayer fee to sign. Refuses an order whose fee would pass the vault's 1% cap, which the vault would reject anyway. */
export function orderFee(ctx: OrderContext, token: Address, amount: bigint): bigint {
  const fee = ctx.feeOf ? ctx.feeOf(token, amount) : relayerFeeFor(amount, ctx.feeBps);
  if (fee * BPS > amount * MAX_RELAYER_FEE_BPS) throw new Error('This amount is too small to cover the network fee on this chain. Use a larger amount.');
  return fee;
}

const deadlineOf = (ctx: OrderContext) => ctx.deadline ?? BigInt(Math.floor((ctx.now ?? Date.now)() / 1000) + 3600);

export interface SignedWithdraw {
  kind: 'withdraw';
  order: {
    account: Hex; token: Address; amount: bigint; to: Address; relayerFee: bigint; relayer: Address; nonce: bigint; deadline: bigint;
  };
  digest: Hex;
  signature: Hex;
}

export function signWithdraw(ctx: OrderContext, p: { token: Address; amount: bigint; to: Address }): SignedWithdraw {
  const order = {
    account: ctx.account.accountId,
    token: p.token,
    amount: p.amount,
    to: p.to,
    relayerFee: orderFee(ctx, p.token, p.amount),
    relayer: ctx.relayer ?? ZERO_ADDRESS,
    nonce: ctx.nonce ?? newNonce(),
    deadline: deadlineOf(ctx),
  };
  const digest = withdrawDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'withdraw', order, digest, signature: ctx.account.sign(digest) };
}

export interface SignedSwap {
  kind: 'swap';
  order: {
    account: Hex; tokenIn: Address; tokenOut: Address; amountIn: bigint; minOut: bigint; routeHash: Hex;
    relayerFee: bigint; relayer: Address; nonce: bigint; deadline: bigint;
  };
  route: { target: Address; data: Hex };
  digest: Hex;
  signature: Hex;
}

export function signSwap(
  ctx: OrderContext,
  p: { tokenIn: Address; tokenOut: Address; amountIn: bigint; minOut: bigint; route: { target: Address; data: Hex } },
): SignedSwap {
  if (p.tokenIn.toLowerCase() === p.tokenOut.toLowerCase()) throw new Error('Pick two different tokens. A token cannot be swapped for itself.');
  if (p.minOut <= 0n) throw new Error('A minimum output is required to protect the swap.');
  const order = {
    account: ctx.account.accountId,
    tokenIn: p.tokenIn,
    tokenOut: p.tokenOut,
    amountIn: p.amountIn,
    minOut: p.minOut,
    routeHash: routeHashFor(p.route.target, p.route.data),
    relayerFee: orderFee(ctx, p.tokenIn, p.amountIn),
    relayer: ctx.relayer ?? ZERO_ADDRESS,
    nonce: ctx.nonce ?? newNonce(),
    deadline: deadlineOf(ctx),
  };
  const digest = swapDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'swap', order, route: p.route, digest, signature: ctx.account.sign(digest) };
}

export function signCancel(ctx: OrderContext, nonce: bigint): { digest: Hex; signature: Hex } {
  const digest = cancelDigest(BigInt(ctx.chainId), ctx.vault, ctx.account.accountId, nonce);
  return { digest, signature: ctx.account.sign(digest) };
}

/** Fee for orders that take it out of proceeds the user cannot know exactly yet: 0 when there is nothing to take it from. */
const feeOnEstimate = (ctx: OrderContext, token: Address, estimate: bigint): bigint => (estimate > 0n ? orderFee(ctx, token, estimate) : 0n);

interface PoolBase { digest: Hex; signature: Hex }
export interface SignedCreateMarket extends PoolBase { kind: 'createMarket'; order: CreateMarketOrder }
export interface SignedAddLiquidity extends PoolBase { kind: 'addLiquidity'; order: AddLiquidityOrder }
export interface SignedRemoveLiquidity extends PoolBase { kind: 'removeLiquidity'; order: RemoveLiquidityOrder }
export interface SignedPoolSwap extends PoolBase { kind: 'poolSwap'; order: PoolSwapOrder }
export interface SignedClaimFees extends PoolBase { kind: 'claimFees'; order: ClaimFeesOrder }
export type SignedPoolOrder = SignedCreateMarket | SignedAddLiquidity | SignedRemoveLiquidity | SignedPoolSwap | SignedClaimFees;
export type SignedOrder = SignedWithdraw | SignedSwap | SignedPoolOrder;

const tail = (ctx: OrderContext, relayerFee: bigint) => ({
  relayerFee, relayer: ctx.relayer ?? ZERO_ADDRESS, nonce: ctx.nonce ?? newNonce(), deadline: deadlineOf(ctx),
});

/** The vault wants token0 < token1; callers pass any order and amounts follow their tokens. */
export function sortPair<T>(a: { token: Address; value: T }, b: { token: Address; value: T }): [typeof a, typeof b] {
  return a.token.toLowerCase() < b.token.toLowerCase() ? [a, b] : [b, a];
}

export function signCreateMarket(ctx: OrderContext, p: { token0: Address; token1: Address; amount0: bigint; amount1: bigint; feeSide?: 0 | 1 }): SignedCreateMarket {
  if (p.token0.toLowerCase() >= p.token1.toLowerCase()) throw new Error('Tokens must be sorted: token0 below token1.');
  if (p.amount0 <= 0n || p.amount1 <= 0n) throw new Error('Both amounts must be greater than zero.');
  const feeSide = p.feeSide ?? 0;
  const order: CreateMarketOrder = {
    account: ctx.account.accountId, token0: p.token0, token1: p.token1, amount0: p.amount0, amount1: p.amount1, feeSide,
    ...tail(ctx, orderFee(ctx, feeSide === 0 ? p.token0 : p.token1, feeSide === 0 ? p.amount0 : p.amount1)),
  };
  const digest = createMarketDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'createMarket', order, digest, signature: ctx.account.sign(digest) };
}

export function signAddLiquidity(ctx: OrderContext, p: { token0: Address; token1: Address; amount0Max: bigint; amount1Max: bigint; minShares: bigint; feeSide?: 0 | 1 }): SignedAddLiquidity {
   if (p.token0.toLowerCase() === p.token1.toLowerCase()) throw new Error('A market needs two different tokens.');
 if (p.amount0Max <= 0n || p.amount1Max <= 0n) throw new Error('Both amounts must be greater than zero.');
  const feeSide = p.feeSide ?? 0;
  const order: AddLiquidityOrder = {
    account: ctx.account.accountId, token0: p.token0, token1: p.token1, amount0Max: p.amount0Max, amount1Max: p.amount1Max,
    minShares: p.minShares, feeSide, ...tail(ctx, orderFee(ctx, feeSide === 0 ? p.token0 : p.token1, feeSide === 0 ? p.amount0Max : p.amount1Max)),
  };
  const digest = addLiquidityDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'addLiquidity', order, digest, signature: ctx.account.sign(digest) };
}

/** `expectedFeeSide` is the proceeds the relayer fee is taken from (estimated from the current reserves). */
export function signRemoveLiquidity(ctx: OrderContext, p: { token0: Address; token1: Address; shares: bigint; min0: bigint; min1: bigint; feeSide?: 0 | 1; expectedFeeSide: bigint }): SignedRemoveLiquidity {
   if (p.token0.toLowerCase() === p.token1.toLowerCase()) throw new Error('A market needs two different tokens.');
 if (p.shares <= 0n) throw new Error('Choose how many shares to remove.');
  const feeSide = p.feeSide ?? 0;
  const order: RemoveLiquidityOrder = {
    account: ctx.account.accountId, token0: p.token0, token1: p.token1, shares: p.shares, min0: p.min0, min1: p.min1, feeSide,
    ...tail(ctx, feeOnEstimate(ctx, feeSide === 0 ? p.token0 : p.token1, p.expectedFeeSide)),
  };
  const digest = removeLiquidityDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'removeLiquidity', order, digest, signature: ctx.account.sign(digest) };
}

export function signPoolSwap(ctx: OrderContext, p: { tokenIn: Address; tokenOut: Address; amountIn: bigint; minOut: bigint }): SignedPoolSwap {
  if (p.tokenIn.toLowerCase() === p.tokenOut.toLowerCase()) throw new Error('Pick two different tokens. A token cannot be swapped for itself.');
  if (p.minOut <= 0n) throw new Error('A minimum output is required to protect the swap.');
  const order: PoolSwapOrder = {
    account: ctx.account.accountId, tokenIn: p.tokenIn, tokenOut: p.tokenOut, amountIn: p.amountIn, minOut: p.minOut,
    ...tail(ctx, orderFee(ctx, p.tokenIn, p.amountIn)),
  };
  const digest = poolSwapDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'poolSwap', order, digest, signature: ctx.account.sign(digest) };
}

export function signClaimFees(ctx: OrderContext, p: { token0: Address; token1: Address; feeSide?: 0 | 1; expectedFeeSide: bigint }): SignedClaimFees {
   if (p.token0.toLowerCase() === p.token1.toLowerCase()) throw new Error('A market needs two different tokens.');
 const feeSide = p.feeSide ?? 0;
  const order: ClaimFeesOrder = {
    account: ctx.account.accountId, token0: p.token0, token1: p.token1, feeSide, ...tail(ctx, feeOnEstimate(ctx, feeSide === 0 ? p.token0 : p.token1, p.expectedFeeSide)),
  };
  const digest = claimFeesDigest(BigInt(ctx.chainId), ctx.vault, order);
  return { kind: 'claimFees', order, digest, signature: ctx.account.sign(digest) };
}

/** Vault function for each order kind that has no route. */
export const VAULT_FUNCTION: Record<Exclude<SignedOrder['kind'], 'swap'>, string> = {
  withdraw: 'withdraw', poolSwap: 'swapPool', createMarket: 'createMarket', addLiquidity: 'addLiquidity',
  removeLiquidity: 'removeLiquidity', claimFees: 'claimFees',
};

/** Body for POST /orders. All numbers travel as decimal strings. */
export function toFeedBody(ctx: OrderContext, signed: SignedOrder): Record<string, unknown> {
  const order = Object.fromEntries(Object.entries(signed.order).map(([k, v]) => [k, typeof v === 'bigint' ? v.toString() : v]));
  return {
    kind: signed.kind,
    chainId: ctx.chainId,
    vault: ctx.vault,
    publicKey: `0x${Array.from(ctx.account.publicKey, (b) => b.toString(16).padStart(2, '0')).join('')}`,
    signature: signed.signature,
    order,
    ...(signed.kind === 'swap' ? { route: signed.route } : {}),
  };
}
