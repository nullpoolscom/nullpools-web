import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialShares, minWithSlippage, quoteAddLiquidity, quotePoolSwap, quoteRemoveLiquidity, sqrt, swapQuoteFor, type Pool } from './pools';

const E18 = 10n ** 18n;
const pool: Pool = {
  id: `0x${'11'.repeat(32)}`, token0: '0x0000000000000000000000000000000000000001', token1: '0x0000000000000000000000000000000000000002',
  reserve0: 1000n * E18, reserve1: 4000n * E18, totalShares: sqrt(1000n * E18 * 4000n * E18), owed0: 0n, owed1: 0n, creator: `0x${'22'.repeat(32)}`,
};

test('swap quote splits the 1% fee 50/20/30 and never loses a unit', () => {
  const q = quotePoolSwap(pool.reserve0, pool.reserve1, 25n * E18);
  assert.equal(q.creatorFee + q.treasuryFee + q.lpFee, q.fee);
  assert.equal(q.gross - q.fee, q.net);
  assert.ok(q.fee * 100n >= q.gross && q.fee * 100n < q.gross + 100n, 'fee is 1% rounded up');
  assert.equal(q.creatorFee, (q.fee * 50n) / 100n);
  assert.equal(q.treasuryFee, (q.fee * 20n) / 100n);
});

test('swap quote follows constant product and k only grows', () => {
  const q = quotePoolSwap(pool.reserve0, pool.reserve1, 100n * E18);
  const newIn = pool.reserve0 + 100n * E18;
  const newOut = pool.reserve1 - q.gross + q.lpFee;
  assert.ok(newIn * newOut >= pool.reserve0 * pool.reserve1);
});

test('direction is picked from the token order', () => {
  const a = swapQuoteFor(pool, pool.token0, E18);
  const b = swapQuoteFor(pool, pool.token1, E18);
  assert.ok(a.net > 3n * E18 && a.net < 4n * E18);
  assert.ok(b.net < E18 / 3n && b.net > E18 / 5n);
});

test('empty input gives an empty quote and a tiny trade has tiny impact', () => {
  assert.equal(quotePoolSwap(0n, 1n, 1n).net, 0n);
  assert.ok(quotePoolSwap(pool.reserve0, pool.reserve1, E18 / 1000n).impactBps <= 1n);
  assert.ok(quotePoolSwap(pool.reserve0, pool.reserve1, 1000n * E18).impactBps >= 4900n);
});

test('add and remove liquidity round trip never returns more than was put in', () => {
  const add = quoteAddLiquidity(pool, 100n * E18, 100n * E18);
  assert.ok(add.used0 <= 100n * E18 && add.used1 <= 100n * E18);
  const grown: Pool = { ...pool, reserve0: pool.reserve0 + add.used0, reserve1: pool.reserve1 + add.used1, totalShares: pool.totalShares + add.shares };
  const back = quoteRemoveLiquidity(grown, add.shares);
  assert.ok(back.out0 <= add.used0 && back.out1 <= add.used1);
  assert.ok(add.used0 - back.out0 <= 2n && add.used1 - back.out1 <= 2n);
});

test('slippage floor and initial shares', () => {
  assert.equal(minWithSlippage(10_000n, 100), 9_900n);
  assert.equal(initialShares(4n, 9n), 6n);
});
