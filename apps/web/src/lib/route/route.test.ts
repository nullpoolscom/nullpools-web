import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Address, Hex } from 'viem';
import { accountFromSeed } from '../mldsa/orders';
import type { RouteApi, ExchangeState } from './api';
import { advance, confirmSent, createRoute, markSent, quoteRoute, type DriveDeps } from './engine';
import { NATIVE_ROUTE_ASSET, planHops, supported } from './plan';
import { clearRoutesForTest, getRoute, nextWalletIndex } from './store';
import { oneTimeWallet } from './wallet';

const ETH_BASE = { ticker: 'eth', network: 'base' };
const ETH_ARB = { ticker: 'eth', network: 'arbitrum' };
const account = `0x${'11'.repeat(32)}` as Hex;
const W = '0x00000000000000000000000000000000000000aa' as Address;

function fakeApi(states: Record<string, ExchangeState> = {}) {
  const created: { from: string; to: string; addressTo: string; refund?: string; amount: string }[] = [];
  const api: RouteApi = {
    configured: async () => true,
    currencies: async () => [],
    range: async () => ({ min: '0.00001', max: null }),
    estimate: async (_a, _b, amount) => String(Number(amount) * 0.99),
    create: async (p) => {
      created.push({ from: `${p.from.ticker}:${p.from.network}`, to: `${p.to.ticker}:${p.to.network}`, addressTo: p.addressTo, refund: p.refund, amount: p.amount });
      const id = `ord${created.length}`;
      return { id, depositAddress: `dep-${id}-${'x'.repeat(24)}`, payoutAddress: p.addressTo, fromAmount: p.amount, toAmount: String(Number(p.amount) * 0.99), status: 'waiting' };
    },
    confirm: async () => undefined,
    state: async (id) => states[id] ?? { id, status: 'waiting', finished: false, failed: false, payinHash: null, payoutHash: null, amountFrom: null, amountTo: null },
  };
  return { api, created };
}
const st = (id: string, status: string, extra: Partial<ExchangeState> = {}): ExchangeState => ({ id, status, finished: status === 'finished', failed: ['failed', 'refunded', 'expired'].includes(status), payinHash: null, payoutHash: null, amountFrom: null, amountTo: null, ...extra });
const deps = (api: RouteApi, over: Partial<DriveDeps> = {}): DriveDeps => ({ api, now: () => 1_000, sleep: async () => undefined, balanceOf: async () => 0n, sweep: async () => { throw new Error('sweep not expected'); }, waitTx: async () => 'success', ...over });

test('same asset on both sides always goes through the middle chain; others can opt in', () => {
  assert.equal(planHops(ETH_BASE, ETH_BASE, false).length, 2);
  assert.equal(planHops(ETH_BASE, ETH_ARB, false).length, 1);
  assert.deepEqual(planHops(ETH_BASE, ETH_ARB, true).map((h) => h.to.ticker), ['strk', 'eth']);
});

test('only chains with a verified asset are offered, and the live list is checked', () => {
  assert.ok(NATIVE_ROUTE_ASSET[8453]);
  assert.equal(NATIVE_ROUTE_ASSET[56], undefined);
  assert.equal(supported([{ ...ETH_BASE, enabled: true, floating: true, addressPattern: null }], ETH_BASE), true);
  assert.equal(supported([{ ...ETH_BASE, enabled: true, floating: false, addressPattern: null }], ETH_BASE), false);
});

test('one-time wallets are deterministic, distinct per index, and never equal the account key', () => {
  const a = accountFromSeed(new Uint8Array(32).fill(7));
  const again = accountFromSeed(new Uint8Array(32).fill(7));
  const other = accountFromSeed(new Uint8Array(32).fill(8));
  assert.equal(oneTimeWallet(a.derive, 0).address, oneTimeWallet(again.derive, 0).address);
  assert.notEqual(oneTimeWallet(a.derive, 0).address, oneTimeWallet(a.derive, 1).address);
  assert.notEqual(oneTimeWallet(a.derive, 0).address, oneTimeWallet(other.derive, 0).address);
});

test('quote flags a hop under the exchange minimum', async () => {
  const { api } = fakeApi();
  const q = await quoteRoute(api, ETH_BASE, ETH_BASE, '0.000001', false);
  assert.equal(q.belowMin, 0);
});

test('a deposit route is built back to front so each payout is the next deposit address', async () => {
  clearRoutesForTest();
  const { api, created } = fakeApi();
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_BASE, to: ETH_BASE, extraHop: false, finalTo: W, refundFirst: '0x' + '22'.repeat(20), refundMiddle: '0x' + '33'.repeat(31), walletIndex: 0, walletAddress: W });
  assert.equal(created.length, 2);
  assert.equal(created[0]!.to, 'eth:base');
  assert.equal(created[0]!.addressTo, W); // last hop pays the one-time wallet
  assert.equal(created[1]!.to, 'strk:starknet');
  assert.equal(created[1]!.addressTo, rec.legs[1]!.depositAddress); // first hop pays hop two
  assert.equal(created[1]!.refund, '0x' + '22'.repeat(20));
  assert.equal(created[0]!.refund, '0x' + '33'.repeat(31));
  assert.equal(rec.stage, 'awaiting_funds');
  assert.equal(getRoute(account, rec.id)?.legs.length, 2);
  assert.equal(nextWalletIndex(account), 1);
  assert.ok(!JSON.stringify(rec).includes('privateKey'));
});

test('deposit: waits for funds, follows the exchange, then deposits once and finishes', async () => {
  clearRoutesForTest();
  const { api } = fakeApi();
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_ARB, to: ETH_BASE, extraHop: false, finalTo: W, refundFirst: '0x' + '22'.repeat(20), walletIndex: 0, walletAddress: W });
  const id = rec.id; const leg = rec.legs[0]!.orderId;
  let sweeps = 0; let bal = 0n;
  const mk = (s: ExchangeState) => deps({ ...fakeApi({ [leg]: s }).api }, { balanceOf: async () => bal, sweep: async () => { sweeps++; bal = 0n; return { hash: `0x${'ab'.repeat(32)}` as Hex, value: 5n }; } });

  assert.equal((await advance(id, account, mk(st(leg, 'waiting'))))?.stage, 'awaiting_funds');
  await confirmSent(api, getRoute(account, id)!, '0xfeedfeedfeed', 1);
  assert.equal((await advance(id, account, mk(st(leg, 'exchanging'))))?.stage, 'swapping');
  assert.equal((await advance(id, account, mk(st(leg, 'finished', { payoutHash: '0xpayout000000' }))))?.stage, 'swapping'); // payout not in the wallet yet
  bal = 10n;
  const after = await advance(id, account, mk(st(leg, 'finished')));
  assert.equal(after?.vaultTx, `0x${'ab'.repeat(32)}`);
  assert.equal(sweeps, 1);
  const done = await advance(id, account, mk(st(leg, 'finished')));
  assert.equal(done?.stage, 'done');
  assert.equal(sweeps, 1, 'a second pass never deposits again');
  assert.ok(done!.log.some((l) => /Deposit confirmed/.test(l.text)));
});

test('a failed or refunded exchange step ends the route with a plain reason and a log line', async () => {
  clearRoutesForTest();
  const { api } = fakeApi();
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_ARB, to: ETH_BASE, extraHop: false, finalTo: W, refundFirst: '0x' + '22'.repeat(20), walletIndex: 0, walletAddress: W });
  const out = await advance(rec.id, account, deps(fakeApi({ [rec.legs[0]!.orderId]: st('x', 'refunded') }).api));
  assert.equal(out?.stage, 'failed');
  assert.match(out!.error ?? '', /refunded/);
});

test('a failed vault deposit keeps the funds recoverable and says so', async () => {
  clearRoutesForTest();
  const { api } = fakeApi();
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_ARB, to: ETH_BASE, extraHop: false, finalTo: W, refundFirst: '0x' + '22'.repeat(20), walletIndex: 0, walletAddress: W });
  const leg = rec.legs[0]!.orderId;
  const out = await advance(rec.id, account, deps(fakeApi({ [leg]: st(leg, 'finished') }).api, { balanceOf: async () => 10n, sweep: async () => { throw new Error('too small for gas'); } }));
  assert.equal(out?.stage, 'failed');
  assert.match(out!.error ?? '', /Recover funds/);
  assert.equal(out?.vaultTx, null);
});

test('withdraw: pays out to the user and finishes when the last step does', async () => {
  clearRoutesForTest();
  const { api, created } = fakeApi();
  const dest = '0x' + '44'.repeat(20);
  const rec = await createRoute(api, { kind: 'withdraw', chainId: 8453, account, amount: '0.01', from: ETH_BASE, to: ETH_BASE, extraHop: false, finalTo: dest, refundFirst: dest, refundMiddle: '0x' + '33'.repeat(31) });
  assert.equal(created[0]!.addressTo, dest);
  assert.equal(rec.stage, 'created');
  const sent = markSent(rec, 'feed1', 'Signed and sent to the relayer feed.', 1);
  assert.equal(sent.stage, 'sending');
  const [a, b] = [rec.legs[0]!.orderId, rec.legs[1]!.orderId];
  assert.equal((await advance(rec.id, account, deps(fakeApi({ [a]: st(a, 'waiting') }).api)))?.stage, 'sending');
  assert.equal((await advance(rec.id, account, deps(fakeApi({ [a]: st(a, 'exchanging') }).api)))?.stage, 'swapping');
  await advance(rec.id, account, deps(fakeApi({ [a]: st(a, 'finished'), [b]: st(b, 'exchanging') }).api));
  const done = await advance(rec.id, account, deps(fakeApi({ [a]: st(a, 'finished'), [b]: st(b, 'finished', { payoutHash: '0xdeadbeef00' }) }).api));
  assert.equal(done?.stage, 'done');
  assert.ok(done!.log.some((l) => l.text.includes(dest)));
});

test('drive keeps going through a dropped connection instead of ending the route', async () => {
  clearRoutesForTest();
  const { api } = fakeApi();
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_ARB, to: ETH_BASE, extraHop: false, finalTo: W, refundFirst: '0x' + '22'.repeat(20), walletIndex: 0, walletAddress: W });
  const leg = rec.legs[0]!.orderId;
  let calls = 0;
  const flaky = deps(fakeApi({ [leg]: st(leg, 'finished') }).api, { balanceOf: async () => { calls++; if (calls === 1) throw new Error('rpc down'); return 10n; }, sweep: async () => ({ hash: `0x${'cd'.repeat(32)}` as Hex, value: 1n }), pollMs: 1 });
  const { drive } = await import('./engine');
  await drive(rec.id, account, flaky, () => false);
  const end = getRoute(account, rec.id)!;
  assert.equal(end.stage, 'done');
  assert.ok(end.log.some((l) => /Connection problem/.test(l.text)));
});

test('a route can be created with no refund addresses', async () => {
  const { api, created } = fakeApi({});
  const rec = await createRoute(api, { kind: 'deposit', chainId: 8453, account, amount: '0.01', from: ETH_BASE, to: ETH_BASE, extraHop: true, finalTo: W, walletIndex: 0, walletAddress: W });
  assert.equal(rec.legs.length, 2);
  assert.equal(created.every((c) => c.refund === undefined), true);
});
