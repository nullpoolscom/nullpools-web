import type { Address } from 'viem';
import { NATIVE_TOKEN } from './abi';

/**
 * The relayer fee the app signs into an order: the network gas for the action plus 20%, plus 0.2% of the order amount.
 * The vault accepts any signed fee up to 1% of the amount. When a price is missing the fee falls back to a flat 0.25%.
 */
export const GAS_MARGIN_PCT = 120n;
export const PERCENT_FEE_BPS = 20n;
export const FALLBACK_FEE_BPS = 25n;
const BPS = 10_000n;

/** Gas budget per relayed action. About 1.3M is typical; the first action on a chain also registers the key (about 5.8M). Both include headroom. */
export const ACTION_GAS = 1_700_000n;
export const FIRST_ACTION_GAS = 6_200_000n;

const ceilDiv = (a: bigint, b: bigint): bigint => (a === 0n ? 0n : (a - 1n) / b + 1n);

export interface FeePricing {
  /** Current gas price in wei. */
  gasPriceWei: bigint;
  /** True when this account has not used the chain yet, so the action also registers its key. */
  firstAction: boolean;
  /** USD price of the chain's native coin: null when the price service has none, undefined when the call failed. */
  nativeUsd: number | null | undefined;
  /**
   * USD price and decimals of a token. `usd` is null when the price service has no price for it, and undefined when the
   * call failed, which says nothing about the token. Null when the token is not known at all.
   */
  token: (address: Address) => { usd: number | null | undefined; decimals: number } | null;
}

/** The price service could not be reached, so a fee cannot be worked out. Not the same as "no price exists". */
export class PriceUnavailableError extends Error {
  constructor() { super('The price service is unreachable right now, so the relayer fee cannot be worked out. Try again in a moment.'); }
}

/** Network gas for one action in wei, with the 20% margin. */
export function gasCostWei(p: Pick<FeePricing, 'gasPriceWei' | 'firstAction'>): bigint {
  return (p.gasPriceWei * (p.firstAction ? FIRST_ACTION_GAS : ACTION_GAS) * GAS_MARGIN_PCT) / 100n;
}

/** `wei` of the chain's native coin worth of value in raw units of `token`, or null when no price exists. Throws PriceUnavailableError when a price call failed. */
export function weiInToken(p: FeePricing, token: Address, wei: bigint): bigint | null {
  if (token.toLowerCase() === NATIVE_TOKEN) return wei;
  const t = p.token(token);
  if (t?.usd === undefined && t !== null) throw new PriceUnavailableError();
  if (p.nativeUsd === undefined) throw new PriceUnavailableError();
  if (!t || !t.usd || !(t.usd > 0) || !p.nativeUsd || !(p.nativeUsd > 0)) return null;
  const nativeAmount = Number(wei) / 1e18;
  const raw = Math.ceil(((nativeAmount * p.nativeUsd) / t.usd) * 10 ** t.decimals);
  return Number.isFinite(raw) && raw > 0 ? BigInt(raw) : null;
}

/** The gas part of the fee in raw units of `token`, or null when no price exists. Throws PriceUnavailableError when the price call failed. */
export function gasFeeInToken(p: FeePricing, token: Address): bigint | null {
  return weiInToken(p, token, gasCostWei(p));
}

/** Full fee for an order whose fee is taken from `amount` of `token`. */
export function relayerFeeWithGas(p: FeePricing | null, token: Address, amount: bigint): bigint {
  const flat = ceilDiv(amount * FALLBACK_FEE_BPS, BPS);
  if (!p) return flat;
  const gas = gasFeeInToken(p, token);
  if (gas === null) return flat;
  return gas + ceilDiv(amount * PERCENT_FEE_BPS, BPS);
}

/** Smallest order amount for which the fee stays within the vault's 1% cap, in raw units of the token. null when there is no gas part. */
export function minimumOrderAmount(p: FeePricing, token: Address): bigint | null {
  const gas = gasFeeInToken(p, token);
  if (gas === null) return null;
  // gas + 0.2% of A must be <= 1% of A, so A >= gas / 0.8%
  return ceilDiv(gas * BPS, 100n - PERCENT_FEE_BPS);
}
