import type { Address, Hex } from 'viem';
import type { ExchangeState, RouteApi } from './api';
import { planHops, type Hop } from './plan';
import { getRoute, saveRoute, withLog } from './store';
import { assetKey, type RouteAsset, type RouteLeg, type RouteRecord } from './types';

const dec = (n: number, max = 8) => { const s = n.toFixed(max); return s.replace(/0+$/, '').replace(/\.$/, '') || '0'; };
const label = (a: RouteAsset) => a.ticker.toUpperCase() + (a.network === a.ticker ? '' : ` on ${a.network}`);

export interface QuoteLeg { hop: Hop; amountIn: string; expectedOut: string; min: string | null }
export interface Quote { legs: QuoteLeg[]; out: string; belowMin: number | null }

/** Prices every hop in order, feeding each estimate into the next, and flags a hop that falls under the exchange minimum. */
export async function quoteRoute(api: RouteApi, from: RouteAsset, to: RouteAsset, amount: string, extraHop: boolean): Promise<Quote> {
  const hops = planHops(from, to, extraHop);
  const legs: QuoteLeg[] = [];
  let carry = amount;
  let belowMin: number | null = null;
  for (let i = 0; i < hops.length; i++) {
    const hop = hops[i]!;
    const [range, out] = await Promise.all([api.range(hop.from, hop.to), api.estimate(hop.from, hop.to, carry)]);
    if (range.min !== null && Number(carry) < Number(range.min) && belowMin === null) belowMin = i;
    legs.push({ hop, amountIn: carry, expectedOut: out, min: range.min });
    carry = out;
  }
  return { legs, out: carry, belowMin };
}

export interface CreateParams {
  kind: 'deposit' | 'withdraw';
  chainId: number;
  account: Hex;
  amount: string;
  from: RouteAsset;
  to: RouteAsset;
  extraHop: boolean;
  /** Where the final payout goes (the one-time wallet for a deposit, the user's address for a withdrawal). */
  finalTo: string;
  /** Refund address on the first asset's chain. */
  refundFirst: string;
  /** Refund address on the middle chain. Only used when there is a middle hop. */
  refundMiddle?: string;
  walletIndex?: number;
  walletAddress?: Address;
  now?: number;
}

const newId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Creates the exchange orders back to front, so each order pays straight into the next one's deposit
 * address. Nothing moves until funds are sent to the first deposit address.
 */
export async function createRoute(api: RouteApi, p: CreateParams): Promise<RouteRecord> {
  const quote = await quoteRoute(api, p.from, p.to, p.amount, p.extraHop);
  if (quote.belowMin !== null) {
    const l = quote.legs[quote.belowMin]!;
    throw new Error(`The amount is too small for this route. Step ${quote.belowMin + 1} needs at least ${l.min} ${l.hop.from.ticker.toUpperCase()}.`);
  }
  const legs: RouteLeg[] = new Array(quote.legs.length);
  let payTo = p.finalTo;
  for (let i = quote.legs.length - 1; i >= 0; i--) {
    const q = quote.legs[i]!;
    const refund = i === 0 ? p.refundFirst : p.refundMiddle;
    if (!refund) throw new Error('A refund address on the middle chain is required.');
    const order = await api.create({ from: q.hop.from, to: q.hop.to, amount: q.amountIn, addressTo: payTo, refund });
    legs[i] = { orderId: order.id, from: q.hop.from, to: q.hop.to, depositAddress: order.depositAddress, payoutAddress: payTo, amountIn: q.amountIn, expectedOut: order.toAmount ?? q.expectedOut, status: order.status ?? 'waiting', payinHash: null, payoutHash: null };
    payTo = order.depositAddress;
  }
  const at = p.now ?? Date.now();
  let rec: RouteRecord = {
    id: newId(), kind: p.kind, createdAt: at, chainId: p.chainId, account: p.account,
    walletIndex: p.walletIndex ?? null, walletAddress: p.walletAddress ?? null, amount: p.amount, finalTo: p.finalTo,
    legs, stage: p.kind === 'deposit' ? 'awaiting_funds' : 'created', vaultTx: null, feedOrderId: null, log: [], error: null,
  };
  rec = withLog(rec, `Route created: ${legs.map((l) => label(l.from)).join(' → ')} → ${label(legs[legs.length - 1]!.to)}.`, 'info', at);
  rec = withLog(rec, `Expected to receive about ${legs[legs.length - 1]!.expectedOut ?? quote.out} ${legs[legs.length - 1]!.to.ticker.toUpperCase()} (the rate can move a little).`, 'info', at);
  return saveRoute(rec);
}

/** Withdraw: the signed order has been delivered. */
export function markSent(rec: RouteRecord, feedOrderId: string | null, note: string, at = Date.now()): RouteRecord {
  return saveRoute(withLog({ ...rec, stage: 'sending', feedOrderId }, note, 'ok', at));
}

/** Deposit: the user's transfer to the exchange was sent from this wallet. */
export async function confirmSent(api: RouteApi, rec: RouteRecord, txHash: string, at = Date.now()): Promise<RouteRecord> {
  const first = rec.legs[0]!;
  let next = withLog({ ...rec, stage: 'swapping' }, `Sent ${first.amountIn} ${first.from.ticker.toUpperCase()} to the exchange (${txHash.slice(0, 10)}…).`, 'ok', at);
  next = saveRoute({ ...next, legs: next.legs.map((l, i) => (i === 0 ? { ...l, payinHash: txHash } : l)) });
  try {
    await api.confirm(first.orderId, { txFrom: txHash, depositAddress: first.depositAddress, targetAddress: first.payoutAddress });
  } catch {
    /* optional: the exchange also finds the deposit by itself */
  }
  return next;
}

export interface DriveDeps {
  api: RouteApi;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  /** Native balance of the one-time wallet. */
  balanceOf: (a: Address) => Promise<bigint>;
  /** Sends the one-time wallet's funds into the vault. Resolves once the transaction is broadcast. */
  sweep: (rec: RouteRecord) => Promise<{ hash: Hex; value: bigint }>;
  /** Waits for the transaction. */
  waitTx: (hash: Hex) => Promise<'success' | 'reverted'>;
  pollMs?: number;
  /** Format a wei amount for the log. */
  fmt?: (wei: bigint) => string;
}

const running = new Set<string>();
const STATUS_TEXT: Record<string, string> = {
  waiting: 'waiting for funds',
  confirming: 'deposit seen, waiting for confirmations',
  verifying: 'checking the deposit',
  exchanging: 'exchanging',
  sending: 'sending the payout',
  finished: 'finished',
  failed: 'failed',
  refunded: 'refunded to the refund address',
  expired: 'expired before funds arrived',
};

function applyState(rec: RouteRecord, i: number, s: ExchangeState, at: number): RouteRecord {
  const leg = rec.legs[i]!;
  let next = rec;
  if (leg.status !== s.status) {
    const tail = rec.legs.length > 1 ? `Step ${i + 1} of ${rec.legs.length}` : 'Exchange';
    next = withLog(next, `${tail}: ${STATUS_TEXT[s.status] ?? s.status}.`, s.failed ? 'error' : s.finished ? 'ok' : 'info', at);
  }
  if (s.payinHash && !leg.payinHash) next = withLog(next, `Step ${i + 1}: exchange received your deposit (${s.payinHash.slice(0, 10)}…).`, 'info', at);
  if (s.payoutHash && !leg.payoutHash) next = withLog(next, `Step ${i + 1}: payout sent (${s.payoutHash.slice(0, 10)}…).`, 'ok', at);
  const legs = next.legs.map((l, j) => (j === i ? { ...l, status: s.status, payinHash: s.payinHash ?? l.payinHash, payoutHash: s.payoutHash ?? l.payoutHash, expectedOut: s.amountTo ?? l.expectedOut } : l));
  return { ...next, legs };
}

/** One pass: read every unfinished leg, then move the route forward if it can move. Safe to call again at any time. */
export async function advance(id: string, account: Hex, d: DriveDeps): Promise<RouteRecord | null> {
  let rec = getRoute(account, id);
  if (!rec || rec.stage === 'done' || rec.stage === 'failed') return rec ?? null;
  const at = d.now();
  for (let i = 0; i < rec.legs.length; i++) {
    const leg = rec.legs[i]!;
    if (leg.status === 'finished') continue;
    let s: ExchangeState;
    try { s = await d.api.state(leg.orderId); } catch (e) { rec = saveRoute(withLog(rec, `Could not reach the exchange status: ${(e as Error).message.split('\n')[0]}. Retrying.`, 'warn', at)); return rec; }
    rec = applyState(rec, i, s, at);
    if (s.failed) {
      const why = s.status === 'refunded' ? 'The exchange refunded the deposit to your refund address.' : s.status === 'expired' ? 'The order expired before the exchange received funds. If you sent funds late, they are refunded.' : 'The exchange could not complete this step.';
      return saveRoute(withLog({ ...rec, stage: 'failed', error: why }, why, 'error', at));
    }
    break; // legs run in order, so only the first unfinished one needs a look
  }
  const first = rec.legs[0]!;
  const last = rec.legs[rec.legs.length - 1]!;
  const lastDone = last.status === 'finished';

  if (rec.kind === 'withdraw') {
    if (lastDone) {
      return saveRoute(withLog({ ...rec, stage: 'done' }, `Delivered to ${rec.finalTo}${last.payoutHash ? ` (${last.payoutHash.slice(0, 10)}…)` : ''}.`, 'ok', at));
    }
    if (first.status === 'waiting') {
      rec = withLog(rec, 'Waiting for a relayer to run your withdrawal. This can take a minute.', 'info', at);
      if (at - (rec.log.find((l) => l.text.startsWith('Signed'))?.at ?? rec.createdAt) > 5 * 60_000) rec = withLog(rec, 'Still no relayer. You can cancel and retry with a higher relayer fee, or execute the withdrawal yourself.', 'warn', at);
      return saveRoute({ ...rec, stage: 'sending' });
    }
    return saveRoute({ ...rec, stage: 'swapping' });
  }

  // deposit
  if (!lastDone) return saveRoute({ ...rec, stage: first.status === 'waiting' && !first.payinHash ? 'awaiting_funds' : 'swapping' });
  if (rec.vaultTx) {
    const r = await d.waitTx(rec.vaultTx);
    if (r === 'success') return saveRoute(withLog({ ...rec, stage: 'done' }, 'Deposit confirmed in the vault.', 'ok', at));
    return saveRoute(withLog({ ...rec, stage: 'failed', error: 'The vault deposit reverted. Your funds are still in the one-time wallet: use Recover funds.' }, 'The vault deposit reverted. Use Recover funds to try again.', 'error', at));
  }
  if (!rec.walletAddress) return saveRoute({ ...rec, stage: 'failed', error: 'This route has no one-time wallet.' });
  const bal = await d.balanceOf(rec.walletAddress);
  if (bal === 0n) return saveRoute(withLog({ ...rec, stage: 'swapping' }, 'Payout sent. Waiting for it to arrive in your one-time wallet.', 'info', at));
  rec = saveRoute(withLog({ ...rec, stage: 'vault_deposit' }, `Funds arrived (${d.fmt ? d.fmt(bal) : bal.toString() + ' wei'}). Depositing into the vault.`, 'info', at));
  try {
    const { hash, value } = await d.sweep(rec);
    rec = saveRoute(withLog({ ...rec, vaultTx: hash }, `Vault deposit sent (${hash.slice(0, 10)}…) for ${d.fmt ? d.fmt(value) : value.toString() + ' wei'}.`, 'ok', d.now()));
  } catch (e) {
    const msg = (e as Error).message.split('\n')[0] ?? 'The deposit failed.';
    return saveRoute(withLog({ ...rec, stage: 'failed', error: `${msg} The funds are safe in the one-time wallet: use Recover funds.` }, msg, 'error', d.now()));
  }
  return rec;
}

/** Keeps advancing a route until it ends or `stop` returns true. Only one loop runs per route. */
export async function drive(id: string, account: Hex, d: DriveDeps, stop: () => boolean): Promise<void> {
  const key = `${account}:${id}`;
  if (running.has(key)) return;
  running.add(key);
  try {
    for (;;) {
      if (stop()) return;
      let rec: RouteRecord | null;
      try {
        rec = await advance(id, account, d);
      } catch (e) {
        // A dropped connection or RPC hiccup must not end a route that is still safe to continue.
        const cur = getRoute(account, id);
        if (cur) saveRoute(withLog(cur, `Connection problem: ${(e as Error).message.split('\n')[0]}. Retrying.`, 'warn', d.now()));
        rec = cur ?? null;
      }
      if (!rec || rec.stage === 'done' || rec.stage === 'failed') return;
      await d.sleep(d.pollMs ?? 6000);
    }
  } finally {
    running.delete(key);
  }
}

export { assetKey };
export const _dec = dec;
