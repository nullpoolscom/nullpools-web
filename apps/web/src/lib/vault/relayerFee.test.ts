import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NATIVE_TOKEN } from './abi';
import { gasCostWei, gasFeeInToken, minimumOrderAmount, PriceUnavailableError, relayerFeeWithGas, type FeePricing } from './relayerFee';

const USDC = '0x00000000000000000000000000000000000000c1' as const;
const NOPRICE = '0x00000000000000000000000000000000000000c2' as const;
const pricing: FeePricing = {
  gasPriceWei: 10n ** 9n, // 1 gwei
  firstAction: false,
  nativeUsd: 2_000,
  token: (a) => (a === USDC ? { usd: 1, decimals: 6 } : null),
};

test('gas cost is the action budget times the price plus 20%', () => {
  assert.equal(gasCostWei(pricing), (10n ** 9n * 1_700_000n * 120n) / 100n);
  assert.ok(gasCostWei({ ...pricing, firstAction: true }) > gasCostWei(pricing));
});

test('native fee is gas plus 0.2% of the amount', () => {
  const amount = 10n ** 18n;
  assert.equal(relayerFeeWithGas(pricing, NATIVE_TOKEN, amount), gasCostWei(pricing) + (amount * 20n) / 10_000n);
});

test('a token fee converts the gas through USD prices', () => {
  // 1.7M gas * 1 gwei * 1.2 = 0.00204 ETH = 4.08 USD = 4.08 USDC
  const gas = gasFeeInToken(pricing, USDC)!;
  assert.equal(gas, 4_080_000n);
  assert.equal(relayerFeeWithGas(pricing, USDC, 1_000_000_000n), 4_080_000n + 2_000_000n);
});

test('falls back to a flat 0.25% when a price is missing or there is no gas quote', () => {
  assert.equal(relayerFeeWithGas(pricing, NOPRICE, 1_000_000n), 2_500n);
  assert.equal(relayerFeeWithGas(null, USDC, 1_000_000n), 2_500n);
  assert.equal(relayerFeeWithGas({ ...pricing, nativeUsd: null }, USDC, 1_000_000n), 2_500n);
});

test('minimum order keeps the fee within the 1% cap', () => {
  const min = minimumOrderAmount(pricing, USDC)!;
  const fee = relayerFeeWithGas(pricing, USDC, min);
  assert.ok(fee * 10_000n <= min * 100n);
  const below = min - 1_000_000n;
  assert.ok(relayerFeeWithGas(pricing, USDC, below) * 10_000n > below * 100n);
  assert.equal(minimumOrderAmount(pricing, NOPRICE), null);
});

test('a failed price call is an error, not a missing price', () => {
  assert.throws(() => relayerFeeWithGas({ ...pricing, nativeUsd: undefined }, USDC, 1_000_000n), PriceUnavailableError);
  assert.throws(() => relayerFeeWithGas({ ...pricing, token: () => ({ usd: undefined, decimals: 6 }) }, USDC, 1_000_000n), PriceUnavailableError);
  // a native fee needs no price at all
  assert.ok(relayerFeeWithGas({ ...pricing, nativeUsd: undefined }, NATIVE_TOKEN, 10n ** 18n) > 0n);
});
