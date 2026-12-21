import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPosition } from './markets';

const pool = (creator: string, owed0 = 0n, owed1 = 0n) => ({ creator, owed0, owed1 }) as never;

test('shares make a position', () => {
  assert.equal(isPosition({ shares: 5n, pool: pool('0xaa') }, '0xbb'), true);
});

test('a creator with fees to claim has a position even without shares', () => {
  assert.equal(isPosition({ shares: 0n, pool: pool('0xAA', 1n) }, '0xaa'), true);
  assert.equal(isPosition({ shares: 0n, pool: pool('0xAA') }, '0xaa'), false);
});

test('someone else with no shares has no position', () => {
  assert.equal(isPosition({ shares: 0n, pool: pool('0xaa', 9n, 9n) }, '0xbb'), false);
  assert.equal(isPosition({ shares: 0n, pool: pool('0xaa', 9n) }, null), false);
});
