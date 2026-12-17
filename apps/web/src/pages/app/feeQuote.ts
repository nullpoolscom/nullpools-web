import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';
import { priceAddressFor, fetchTokenLookup, type TokenLookup } from '../../lib/market/dexscreener';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { formatAmount } from '../../lib/vault/format';
import { formatUnits } from 'viem';
import { gasFeeInToken, minimumOrderAmount, PriceUnavailableError, relayerFeeWithGas, type FeePricing } from '../../lib/vault/relayerFee';
import type { Delivery } from './actions';
import type { EvmChainInfo } from '../../lib/evmChains';
import { publicClientFor, type VaultView } from './data';

export interface FeeQuote {
  /** Full relayer fee for an order taking it from `amount` of `token`. Throws PriceUnavailableError while prices or the gas price are not available. */
  feeOf: (token: Address, amount: bigint) => bigint;
  /** True when the fee for this token is the flat 0.25% because the price service has no price for it. */
  isFlat: (token: Address) => boolean;
  /** Smallest amount the vault accepts through a relayer for this token (fee within its 1% cap). null when there is no limit, or it cannot be worked out yet. */
  minAmount: (token: Address) => bigint | null;
}

const REFRESH_MS = 30_000;
const RETRY_FAILED_MS = 12_000;

/**
 * Prices the relayer fee for the chosen chain: the gas price from its RPC and DexScreener prices for the native coin
 * and every listed token. A token DexScreener does not know gets the flat 0.25%; a failed call is never read as "no price".
 */
export function useFeeQuote(chain: EvmChainInfo, view: VaultView): FeeQuote {
  const [gasPrice, setGasPrice] = useState<bigint | null | undefined>(undefined); // undefined loading, null failed
  const [lookups, setLookups] = useState<Record<string, TokenLookup | undefined>>({});
  const [tick, setTick] = useState(0);
  const tokens = view.tokens;
  const nativeAddr = useMemo(() => priceAddressFor(chain.chainId, chain.nativeSymbol, { address: NATIVE_TOKEN, symbol: chain.nativeSymbol, decimals: 18 }, tokens), [chain.chainId, chain.nativeSymbol, tokens]);
  const tokenKey = tokens.map((t) => t.address.toLowerCase()).join(',');

  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), REFRESH_MS); return () => clearInterval(t); }, []);

  useEffect(() => {
    let live = true;
    const pub = publicClientFor(chain);
    if (!pub) { setGasPrice(null); return; }
    pub.getGasPrice().then((g) => { if (live) setGasPrice(g); }).catch(() => { if (live) setGasPrice((p) => (p === undefined ? null : p)); });
    return () => { live = false; };
  }, [chain, tick]);

  const failedKey = Object.entries(lookups).filter(([, v]) => v?.status === 'error').map(([k]) => k).join(',');
  useEffect(() => {
    if (!failedKey) return;
    const t = setTimeout(() => setTick((n) => n + 1), RETRY_FAILED_MS);
    return () => clearTimeout(t);
  }, [failedKey]);

  useEffect(() => {
    let live = true;
    const wanted = [...new Set([...(nativeAddr ? [nativeAddr] : []), ...tokens.filter((t) => t.address.toLowerCase() !== NATIVE_TOKEN).map((t) => t.address)].map((a) => a.toLowerCase()))];
    for (const a of wanted) {
      fetchTokenLookup(chain.id, a).then((r) => { if (live) setLookups((m) => (m[a] === r ? m : { ...m, [a]: r })); });
    }
    return () => { live = false; };
  }, [chain.id, nativeAddr, tokenKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const pricing = useMemo((): FeePricing | null => {
    if (typeof gasPrice !== 'bigint') return null;
    const usdOf = (addr: string | null): number | null | undefined => {
      if (!addr) return null; // no price source for it at all
      const r = lookups[addr.toLowerCase()];
      if (!r) return undefined; // still loading
      if (r.status === 'error') return undefined; // the call failed
      return r.status === 'ok' ? r.info.priceUsd : null; // answered: a price, or none
    };
    return {
      gasPriceWei: gasPrice,
      firstAction: !view.keyRegistered,
      nativeUsd: usdOf(nativeAddr),
      token: (a) => {
        const meta = tokens.find((t) => t.address.toLowerCase() === a.toLowerCase());
        return meta ? { usd: usdOf(meta.address), decimals: meta.decimals } : null;
      },
    };
  }, [gasPrice, lookups, nativeAddr, tokens, view.keyRegistered]);

  const feeOf = useCallback((token: Address, amount: bigint): bigint => {
    if (!pricing) throw new PriceUnavailableError();
    return relayerFeeWithGas(pricing, token, amount);
  }, [pricing]);
  const isFlat = useCallback((token: Address): boolean => {
    if (!pricing) return false;
    try { return gasFeeInToken(pricing, token) === null; } catch { return false; }
  }, [pricing]);
  const minAmount = useCallback((token: Address): bigint | null => {
    if (!pricing) return null;
    try { return minimumOrderAmount(pricing, token); } catch { return null; }
  }, [pricing]);
  return useMemo(() => ({ feeOf, isFlat, minAmount }), [feeOf, isFlat, minAmount]);
}

/** One line telling the person what the relayer fee will be for this order, or why it cannot be worked out yet. */
export function feeNote(q: FeeQuote, token: Address, symbol: string, decimals: number, amount: bigint | null): string | null {
  if (amount === null || amount <= 0n) return null;
  try {
    const fee = q.feeOf(token, amount);
    const text = `About ${formatAmount(fee, decimals, 6)} ${symbol}`;
    return q.isFlat(token) ? `${text} (flat 0.25%: ${symbol} has no market price to measure the network gas against).` : `${text}, which covers the network gas and 20% more, plus 0.2% of the amount.`;
  } catch (e) {
    return e instanceof PriceUnavailableError ? 'The fee is being worked out. If this stays, the price service or the chain RPC is not answering.' : (e as Error).message;
  }
}

/** Executing it yourself pays no relayer, so the signed fee is zero and there is no minimum. Every other route signs the priced fee. */
export function feeFor(q: FeeQuote, via: Delivery): FeeQuote['feeOf'] {
  return via === 'self' ? () => 0n : q.feeOf;
}

export interface RelayGate {
  /** The smallest amount a relayer will take, rounded up for display; null when there is no minimum. */
  minText: string | null;
  symbol: string;
  /** The entered amount is below the minimum, so a relayer could not be paid. */
  tooSmall: boolean;
}

/** The relayer minimum for the amount the fee is taken from. Never applies when the person executes it themselves. */
export function relayGate(q: FeeQuote, via: Delivery, token: Address, decimals: number, symbol: string, amount: bigint | null): RelayGate {
  if (via === 'self') return { minText: null, symbol, tooSmall: false };
  const min = q.minAmount(token);
  if (min === null) return { minText: null, symbol, tooSmall: false };
  const step = decimals > 6 ? 10n ** BigInt(decimals - 6) : 1n;
  const up = ((min + step - 1n) / step) * step; // round up so typing the shown number always passes
  return { minText: formatUnits(up, decimals), symbol, tooSmall: amount !== null && amount > 0n && amount < min };
}
