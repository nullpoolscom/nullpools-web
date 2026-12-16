import type { Address, Hex } from 'viem';
import { cancelDigest, routeHashFor, swapDigest, withdrawDigest, ZERO_ADDRESS, type ShadowAccount } from '../mldsa/orders';

/** Default relayer reward, in basis points of the order amount (0.1%). The vault caps it at 1%. */
export const DEFAULT_RELAYER_FEE_BPS = 10n;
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
    relayerFee: relayerFeeFor(p.amount, ctx.feeBps),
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
  if (p.minOut <= 0n) throw new Error('A minimum output is required to protect the swap.');
  const order = {
    account: ctx.account.accountId,
    tokenIn: p.tokenIn,
    tokenOut: p.tokenOut,
    amountIn: p.amountIn,
    minOut: p.minOut,
    routeHash: routeHashFor(p.route.target, p.route.data),
    relayerFee: relayerFeeFor(p.amountIn, ctx.feeBps),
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

/** Body for POST /orders. All numbers travel as decimal strings. */
export function toFeedBody(ctx: OrderContext, signed: SignedWithdraw | SignedSwap): Record<string, unknown> {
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
