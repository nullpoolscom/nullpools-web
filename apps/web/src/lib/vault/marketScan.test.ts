import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Address, PublicClient } from 'viem';
import { scanMarketPairs } from './pools';

const VAULT = '0xC33f5be802489609fFeeB08A7d983303e3700000' as Address;
const A = '0x00000000000000000000000000000000000000aa';
const B = '0x00000000000000000000000000000000000000bb';

/** A node that refuses log requests wider than `limit` blocks and holds one market at `at`. */
const node = (latest: bigint, limit: bigint, at: bigint) => ({
  getBlockNumber: async () => latest,
  getContractEvents: async (p: { fromBlock: bigint; toBlock: bigint }) => {
    if (p.toBlock - p.fromBlock + 1n > limit) throw new Error('block range too large');
    return at >= p.fromBlock && at <= p.toBlock ? [{ args: { token0: A, token1: B } }] : [];
  },
}) as unknown as PublicClient;

test('a node that caps the log range still finds the market', async () => {
  const r = await scanMarketPairs(node(1_000_000n, 5_000n, 999_900n), VAULT, { fromBlock: 600_000n });
  assert.equal(r.pairs.length, 1);
  assert.equal(r.failed, 0);
});

test('a range the node never answers is counted, not read as no markets', async () => {
  const pub = { getBlockNumber: async () => 100_000n, getContractEvents: async () => { throw new Error('rate limited'); } } as unknown as PublicClient;
  await assert.rejects(scanMarketPairs(pub, VAULT, { fromBlock: 0n, maxChunks: 2 }), /rate limited/);
});
