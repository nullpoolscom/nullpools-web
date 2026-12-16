import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  activeSelection,
  gasStatus,
  RELAYED_ACTION_GAS,
  requiredGasBalance,
} from './relayerGas.ts';

test('required balance scales with gas price and L2 margin', () => {
  const price = 10n * 10n ** 9n; // 10 gwei
  const l1 = requiredGasBalance(price, false);
  const l2 = requiredGasBalance(price, true);
  assert.equal(l1, (price * RELAYED_ACTION_GAS * 5n * 125n) / 100n);
  assert.equal(l2, (price * RELAYED_ACTION_GAS * 5n * 200n) / 100n);
  assert.ok(l2 > l1);
});

test('gas status needs both numbers and compares inclusively', () => {
  assert.equal(gasStatus(null, 1n), 'unknown');
  assert.equal(gasStatus(1n, null), 'unknown');
  assert.equal(gasStatus(5n, 5n), 'ok');
  assert.equal(gasStatus(4n, 5n), 'low');
});

test('active selection drops chains that are no longer funded', () => {
  const result = activeSelection(['base', 'ethereum', 'bnb'], {
    base: 'ok',
    ethereum: 'low',
    bnb: 'unknown',
  });
  assert.deepEqual(result, ['base']);
});
