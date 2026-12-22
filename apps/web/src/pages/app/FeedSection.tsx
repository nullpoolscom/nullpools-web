import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Address } from 'viem';
import { activeEvmChains, explorerTxUrl, starknetLedger, type EvmChainInfo } from '../../lib/evmChains';
import { LedgerReader } from '../../lib/starknet/ledgerFeed';
import { fetchTokenLookup, priceAddressFor } from '../../lib/market/dexscreener';
import { NATIVE_TOKEN, vaultAbi } from '../../lib/vault/abi';
import { listAllOrders, listOrderHistory, reportMarketTx, reportOrderTx, type RelayableOrder } from '../../lib/vault/api';
import { readTokenMeta, type TokenMeta } from '../../lib/vault/chain';
import { DRY_RUN_FROM, executeInspected, inspectOrder, tokensOf, type Inspection } from '../../lib/vault/feedRelay';
import { formatAmount, shortHex } from '../../lib/vault/format';
import { useAction } from './actions';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { NotDeployed, PageTitle, Progress, ChainPicker, primaryBtn, subCard, noticeError } from './kit';

const KIND: Record<RelayableOrder['kind'], string> = {
  withdraw: 'Withdraw', swap: 'Swap', poolSwap: 'Swap', createMarket: 'Create pool', addLiquidity: 'Add liquidity', removeLiquidity: 'Remove liquidity', claimFees: 'Claim fees',
};

/** Name, decimals and market price of every token the feed mentions on this chain. Cached for the life of the page. */
function useTokenFacts(chainKey: number, load: (a: Address) => Promise<{ meta: TokenMeta; usd: number | null }>) {
  const [facts, setFacts] = useState<Record<string, { meta: TokenMeta; usd: number | null }>>({});
  const asked = useRef(new Set<string>());
  const want = useCallback((addrs: Address[]) => {
    for (const a of addrs) {
      const k = a.toLowerCase();
      if (asked.current.has(k)) continue;
      asked.current.add(k);
      void load(a).then((f) => setFacts((m) => ({ ...m, [k]: f }))).catch(() => asked.current.delete(k));
    }
  }, [load]);
  useEffect(() => { asked.current.clear(); setFacts({}); }, [chainKey]);
  return { facts, want };
}

function describe(o: RelayableOrder, sym: (a: string | undefined) => string, amt: (a: string | undefined, raw: string | undefined) => string): { title: string; detail: string } {
  const f = o.order;
  switch (o.kind) {
    case 'withdraw': return { title: 'Withdraw', detail: `${amt(f.token, f.amount)} ${sym(f.token)}` };
    case 'swap': case 'poolSwap': return { title: `Swap ${sym(f.tokenIn)} to ${sym(f.tokenOut)}`, detail: `${amt(f.tokenIn, f.amountIn)} ${sym(f.tokenIn)}` };
    case 'createMarket': return { title: `Create pool ${sym(f.token0)} / ${sym(f.token1)}`, detail: `${amt(f.token0, f.amount0)} ${sym(f.token0)} + ${amt(f.token1, f.amount1)} ${sym(f.token1)}` };
    case 'addLiquidity': return { title: `Add liquidity ${sym(f.token0)} / ${sym(f.token1)}`, detail: `up to ${amt(f.token0, f.amount0Max)} ${sym(f.token0)} + ${amt(f.token1, f.amount1Max)} ${sym(f.token1)}` };
    case 'removeLiquidity': return { title: `Remove liquidity ${sym(f.token0)} / ${sym(f.token1)}`, detail: 'burn pool shares' };
    default: return { title: `Claim fees ${sym(f.token0)} / ${sym(f.token1)}`, detail: 'creator fees' };
  }
}

/** One reader for the page's life: it remembers its place in the ledger, so a refresh only reads what is new. */
let ledgerReader: LedgerReader | null = null;
const ledger = () => {
  if (!starknetLedger.address) return null;
  ledgerReader ??= new LedgerReader((input, init) => fetch(input, init), { rpcUrl: '/api/starknet-rpc', ledger: starknetLedger.address, lookbackBlocks: 6000 });
  return ledgerReader;
};

const ago = (at: number, now: number) => { const d = Math.max(0, now - at); return d < 90 ? 'just now' : d < 5400 ? `${Math.round(d / 60)} min ago` : d < 129600 ? `${Math.round(d / 3600)} h ago` : `${Math.round(d / 86400)} d ago`; };
const mins = (sec: number) => (sec <= 0 ? 'expired' : sec < 90 ? `${sec}s` : `${Math.round(sec / 60)} min`);

/** The Feed across every chain: open or executed orders from the API, with the chain on each row. Execution happens on the chain's own view. */
function AllChainsFeed({ tab, onPick }: { tab: 'open' | 'executed'; onPick: (c: EvmChainInfo) => void }) {
  const [orders, setOrders] = useState<RelayableOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [meta, setMeta] = useState<Record<string, TokenMeta>>({});
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const asked = useRef(new Set<string>());
  const chainOf = (id: number) => activeEvmChains.find((c) => c.chainId === id);

  useEffect(() => {
    setOrders(null); setFailed(false);
    let live = true;
    const pull = () => void (tab === 'open' ? listAllOrders(undefined, undefined) : listOrderHistory(undefined, undefined))
      .then((list) => { if (live) { setOrders(list); setFailed(false); setNow(Math.floor(Date.now() / 1000)); } })
      .catch(() => { if (live) setFailed(true); });
    pull();
    const id = window.setInterval(pull, 15_000);
    return () => { live = false; window.clearInterval(id); };
  }, [tab]);

  // Names and decimals of the tokens on the rows, read once per chain and token.
  useEffect(() => {
    for (const o of orders ?? []) {
      const c = chainOf(o.chainId);
      if (!c) continue;
      for (const t of tokensOf(o)) {
        const k = `${o.chainId}:${t.toLowerCase()}`;
        if (asked.current.has(k)) continue;
        asked.current.add(k);
        const client = publicClientFor(c);
        if (!client) continue;
        void readTokenMeta(client, t, c.nativeSymbol).then((m) => setMeta((x) => ({ ...x, [k]: m }))).catch(() => asked.current.delete(k));
      }
    }
  }, [orders]);

  if (orders === null) return <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{failed ? 'Could not load the feed. Try again in a moment.' : <Progress step="Loading the feed" />}</div>;
  if (orders.length === 0) return <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{tab === 'open' ? 'No open orders on any chain right now.' : 'No order has been executed in the last week.'}</div>;
  return (
    <ul className="space-y-3">
      {orders.map((o) => {
        const c = chainOf(o.chainId);
        const m = (a?: string) => (a ? meta[`${o.chainId}:${a.toLowerCase()}`] : undefined);
        const sym = (a?: string) => m(a)?.symbol ?? (a ? shortHex(a, 4, 3) : '');
        const amt = (a?: string, raw?: string) => { const t = m(a); return raw !== undefined && t ? formatAmount(BigInt(raw), t.decimals) : '…'; };
        const d = describe(o, sym, amt);
        const feeTok = (o.order.token ?? o.order.tokenIn ?? (Number(o.order.feeSide) === 0 ? o.order.token0 : o.order.token1)) as string | undefined;
        const ft = m(feeTok);
        const tx = o.reportedTx && c ? explorerTxUrl(c, o.reportedTx) : null;
        return (
          <li key={o.id} className={`${subCard} grid gap-3 p-4 sm:grid-cols-[1.7fr_1fr_.8fr_.8fr_150px] sm:items-center`}>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold"><span className="truncate">{d.title}</span>
                {o.source === 'ledger' && <span title="Read from the public Starknet ledger" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[.14] bg-white/[.05] px-2 py-0.5 text-[10px] font-semibold text-[#d6d1e6]"><img src="/chains/starknet.svg" alt="" width={11} height={11} />Starknet ledger</span>}
              </p>
              <p className="truncate text-[12px] text-[#9d96b2]">{d.detail}</p>
            </div>
            <div className="flex items-center gap-2 text-[13px] text-[#cfc8e4]">{c && <img src={c.logo} alt="" width={18} height={18} className="rounded-full" />}{c?.name ?? `Chain ${o.chainId}`}</div>
            <div><p className="text-[10px] uppercase tracking-wide text-[#7d768f] sm:hidden">Fee</p><p className="text-[13px] font-semibold text-[#a3f0a3]">{ft ? `${formatAmount(BigInt(o.relayerFee), ft.decimals)} ${ft.symbol}` : '…'}</p></div>
            <p className="text-[13px] text-[#9d96b2]">{tab === 'open' ? mins(o.deadline - now) : <span className="inline-flex items-center gap-2"><span className="rounded-full border border-[#a3f0a3]/30 bg-[#a3f0a3]/[.08] px-2.5 py-0.5 text-[12px] font-semibold text-[#a3f0a3]">Executed</span>{o.settledAt ? ago(o.settledAt, now) : ''}</span>}</p>
            {tab === 'open'
              ? <button className={primaryBtn + ' !py-2.5 text-[13px]'} disabled={!c} onClick={() => c && onPick(c)}>Open on {c?.name ?? 'chain'}</button>
              : tx ? <a className="text-[13px] underline" href={tx} target="_blank" rel="noreferrer">View transaction</a> : <span />}
          </li>
        );
      })}
    </ul>
  );
}

export default function FeedSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, link } = ctx;
  const pub = useMemo(() => publicClientFor(chain), [chain]);
  const getWallet = useWalletClient(link, chain);
  const run = useAction();
  const [orders, setOrders] = useState<RelayableOrder[] | null>(null);
  const [onLedger, setOnLedger] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState<RelayableOrder[]>([]);
  // The Feed opens on every chain at once; picking a chain narrows it to that chain's own view, where orders can be executed.
  const [scope, setScope] = useState<'all' | 'chain'>('all');
  const [tab, setTab] = useState<'open' | 'executed'>('open');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<Record<string, Inspection>>({});
  const [onlyGood, setOnlyGood] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [gasUsd, setGasUsd] = useState<{ native: number | null }>({ native: null });
  const from = link.address ?? DRY_RUN_FROM;

  const load = useCallback(async (a: Address) => {
    const meta = await readTokenMeta(pub!, a, chain.nativeSymbol);
    const pa = priceAddressFor(chain.chainId, chain.nativeSymbol, meta, []);
    const r = pa ? await fetchTokenLookup(chain.id, pa) : null;
    return { meta, usd: r && r.status === 'ok' ? r.info.priceUsd : null };
  }, [pub, chain]);
  const { facts, want } = useTokenFacts(chain.chainId, load);

  // The native coin's price, to turn gas into the fee token.
  useEffect(() => {
    setGasUsd({ native: null });
    const pa = priceAddressFor(chain.chainId, chain.nativeSymbol, { address: NATIVE_TOKEN, symbol: chain.nativeSymbol, decimals: 18 }, []);
    if (!pa) return;
    let live = true;
    void fetchTokenLookup(chain.id, pa).then((r) => { if (live && r.status === 'ok') setGasUsd({ native: r.info.priceUsd }); });
    return () => { live = false; };
  }, [chain]);

  useEffect(() => { setOrders(null); setInfo({}); setError(null); }, [chain, link.address]);

  // Poll the feed, dry-run every new order, and re-check that the open ones are still open.
  useEffect(() => {
    if (scope === 'all' || !chain.vault || !pub) return;
    let live = true;
    const seen = new Map<string, Inspection>();
    const tick = async () => {
      try {
        // The API keeps every order in its database and reads the Starknet ledger itself, so this is one cheap call. Only when the API
        // is down does the page read the ledger directly, through the RPC proxy, so the feed still works for everyone.
        const fromApi = await listAllOrders(chain.chainId, chain.vault!).catch(() => null);
        const lr = fromApi === null ? ledger() : null;
        const fromLedger = fromApi !== null ? ([] as RelayableOrder[]) : lr ? await lr.poll().then(() => lr.open(chain.chainId, chain.vault!)).catch(() => null) : null;
        if (fromApi === null && fromLedger === null) throw new Error('Could not load the feed. Try again in a moment.');
        const byNonce = new Map<string, RelayableOrder>();
        for (const o of [...(fromApi ?? []), ...(fromLedger ?? [])]) {
          const k = `${o.account}:${o.order.nonce}`.toLowerCase();
          if (!byNonce.has(k)) byNonce.set(k, o);
        }
        const ledgerKeys = new Set([...(fromLedger ?? []), ...(fromApi ?? []).filter((o) => o.source === 'ledger')].map((o) => `${o.account}:${o.order.nonce}`.toLowerCase()));
        const list = [...byNonce.values()].filter((o) => o.deadline * 1000 > Date.now()).sort((a, b) => Number(BigInt(b.relayerFee) - BigInt(a.relayerFee))).slice(0, 40);
        if (!live) return;
        setOnLedger(new Set(list.filter((o) => ledgerKeys.has(`${o.account}:${o.order.nonce}`.toLowerCase())).map((o) => o.id)));
        setOrders(list); setError(null); setNow(Math.floor(Date.now() / 1000));
        want(list.flatMap((o) => tokensOf(o)));
        const todo = list.filter((o) => { const c = seen.get(o.id); return !c || c.status === 'ready'; });
        let i = 0;
        const worker = async () => {
          while (live && i < todo.length) {
            const o = todo[i++]!;
            const cached = seen.get(o.id);
            const next = cached?.status === 'ready' && !(await pub.readContract({ address: chain.vault!, abi: vaultAbi, functionName: 'nonceUsed', args: [o.account, BigInt(o.order.nonce!)] }).catch(() => false))
              ? cached
              : await inspectOrder(pub, chain.vault!, o, from, Math.floor(Date.now() / 1000), !!link.address).catch((e): Inspection => ({ status: 'reverts', reason: (e as Error).message.split('\n')[0] ?? 'Could not check' }));
            seen.set(o.id, next);
            if (live) setInfo((m) => ({ ...m, [o.id]: next }));
          }
        };
        await Promise.all([worker(), worker(), worker()]);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message.split('\n')[0] ?? 'Could not load the feed.' : 'Could not load the feed.');
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 12_000);
    return () => { live = false; window.clearInterval(id); };
  }, [chain, pub, from, link.address, want, scope]);

  // Orders that already ran stay visible for a week, so a sender can see that theirs went through.
  useEffect(() => {
    setHistory([]);
    if (scope === 'all' || !chain.vault) return;
    let live = true;
    const pull = () => void listOrderHistory(chain.chainId, chain.vault!).then((h) => { if (live) { setHistory(h); want(h.flatMap((o) => tokensOf(o))); } }).catch(() => undefined);
    pull();
    const id = window.setInterval(pull, 30_000);
    return () => { live = false; window.clearInterval(id); };
  }, [chain, want, scope]);

  const sym = (a?: string) => (a ? facts[a.toLowerCase()]?.meta.symbol ?? shortHex(a, 4, 3) : '');
  const amt = (a?: string, raw?: string) => { const m = a ? facts[a.toLowerCase()]?.meta : undefined; return raw !== undefined && m ? formatAmount(BigInt(raw), m.decimals) : '…'; };

  /** What the order pays minus what its gas costs, in the fee token. null when a price is missing. */
  const money = (o: RelayableOrder, ins: Inspection | undefined) => {
    const ft = (ins?.status === 'ready' ? ins.feeToken : o.order.token ?? o.order.tokenIn ?? (Number(o.order.feeSide) === 0 ? o.order.token0 : o.order.token1)) as string | undefined;
    const f = ft ? facts[ft.toLowerCase()] : undefined;
    const fee = BigInt(o.relayerFee);
    if (!f) return { feeText: '…', gasText: '…', net: null as bigint | null, netText: '—', symbol: '' };
    const feeText = `${formatAmount(fee, f.meta.decimals)} ${f.meta.symbol}`;
    if (ins?.status !== 'ready') return { feeText, gasText: '—', net: null, netText: '—', symbol: f.meta.symbol };
    const wei = ins.gas * ins.gasPrice;
    const isNative = f.meta.address.toLowerCase() === NATIVE_TOKEN;
    const gasInToken = isNative ? wei : gasUsd.native && f.usd ? BigInt(Math.ceil(((Number(wei) / 1e18) * gasUsd.native) / f.usd * 10 ** f.meta.decimals)) : null;
    if (gasInToken === null) return { feeText, gasText: `${formatAmount(wei, 18, 6)} ${chain.nativeSymbol}`, net: null, netText: 'No price', symbol: f.meta.symbol };
    const net = fee - gasInToken;
    return { feeText, gasText: `~${formatAmount(gasInToken, f.meta.decimals)} ${f.meta.symbol}`, net, netText: `${net >= 0n ? '+' : '−'}${formatAmount(net >= 0n ? net : -net, f.meta.decimals)} ${f.meta.symbol}`, symbol: f.meta.symbol };
  };

  const execute = (o: RelayableOrder) => {
    setBusyId(o.id);
    return run.run(async (step) => {
      if (!pub || !chain.vault) throw new Error('The vault is not deployed on this chain yet.');
      if (!link.address) throw new Error('Connect a wallet first.');
      step('Checking the order again');
      const fresh = await inspectOrder(pub, chain.vault, o, link.address, Math.floor(Date.now() / 1000), true);
      if (fresh.status !== 'ready') { setInfo((m) => ({ ...m, [o.id]: fresh })); throw new Error(fresh.reason); }
      step('Confirm the transaction in your wallet');
      const wallet = await getWallet();
      const hash = await executeInspected(pub, wallet, fresh);
      void reportOrderTx(o.id, hash);
      if (o.kind === 'createMarket') void reportMarketTx(chain.chainId, hash);
      setInfo((m) => ({ ...m, [o.id]: { status: 'taken', reason: 'Executed by you' } }));
      return { message: 'Executed from your wallet. The fee is now in it.', hash };
    }).finally(() => setBusyId(null));
  };

  const rank = (i: Inspection | undefined) => (i?.status === 'ready' ? 0 : i === undefined ? 1 : i.status === 'reserved' ? 3 : i.status === 'reverts' ? 2 : 4);
  const all = (orders ?? []).map((o) => ({ o, ins: info[o.id], m: money(o, info[o.id]) }));
  // An order the contract itself rejects (price moved, already used) cannot run as signed, so it is not listed.
  const hidden = all.filter((r) => r.ins?.status === 'reverts' && r.ins.final).length;
  const rows = all.filter((r) => !(r.ins?.status === 'reverts' && r.ins.final))
    .filter((r) => !onlyGood || (r.ins?.status === 'ready' && (r.m.net === null || r.m.net >= 0n)))
    .sort((a, b) => rank(a.ins) - rank(b.ins));
  const openCount = (orders ?? []).filter((o) => info[o.id]?.status === 'ready').length;

  return (
    <div>
      <PageTitle title="Feed" subtitle="Signed orders waiting for a relayer. Execute one from your own wallet, pay its gas, and the fee inside the order is paid to you. There is no server to run. Every order is also on the public Starknet ledger, so no relayer depends on this page." action={<div className="flex items-end gap-2.5">
        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')} className={`whitespace-nowrap rounded-xl border px-4 py-3.5 text-[13px] font-semibold transition ${scope === 'all' ? 'border-[#ff812c]/50 bg-[#ff812c]/[.12] text-[#ffad62]' : 'border-white/[.16] text-[#cfc8e4] hover:border-white/[.32]'}`}>All chains</button>
        <div className="w-[220px]"><ChainPicker value={chain} onChange={(c) => { setChain(c); setScope('chain'); }} /></div>
      </div>} />
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Orders">
        {(['open', 'executed'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-xl border px-4 py-1.5 text-[13px] font-semibold transition ${tab === t ? 'border-[#ff812c]/50 bg-[#ff812c]/[.12] text-[#ffad62]' : 'border-white/[.16] text-[#cfc8e4] hover:border-white/[.32]'}`}>{t === 'open' ? 'Open' : 'Executed'}</button>
        ))}
      </div>
      {scope === 'all' ? <AllChainsFeed tab={tab} onPick={(c) => { setChain(c); setScope('chain'); setTab('open'); }} /> : !chain.vault ? <div className={`${subCard} p-8 text-center`}><NotDeployed ctx={ctx} center /></div> : (
        <>
          {tab === 'open' && (<>
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <span className="rounded-xl border border-[#ff812c]/50 bg-[#ff812c]/[.12] px-3 py-1.5 text-[12px] font-semibold text-[#ffad62]">Ready {openCount}</span>
            <button type="button" aria-pressed={onlyGood} onClick={() => setOnlyGood((v) => !v)} className={`rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition ${onlyGood ? 'border-[#ff812c]/50 bg-[#ff812c]/[.12] text-[#ffad62]' : 'border-white/[.16] text-[#cfc8e4] hover:border-white/[.32]'}`}>Profitable only</button>
            <span className="flex-1" />
            {link.address
              ? <span className="text-[12px] text-[#9d96b2]">Executing as {shortHex(link.address, 4, 4)}</span>
              : <button type="button" className="text-[12px] font-semibold text-[#ffad62] underline underline-offset-4" onClick={link.connect}>Connect a wallet to execute</button>}
          </div>
          {error && <p className={noticeError}>{error}</p>}
          {hidden > 0 && <p className="mb-3 text-[12px] text-[#8b8499]">{hidden} order{hidden === 1 ? '' : 's'} hidden: the contract would reject {hidden === 1 ? 'it' : 'them'} right now (for example the price moved or it was already used).</p>}
          {run.busy && <div className="mb-4"><Progress step={run.step} /></div>}
          {run.error && <p role="alert" className={noticeError}>{run.error}</p>}
          {run.done && <p className="mb-4 text-[12px] text-[#a3f0a3]">{run.done.message}{run.done.hash && explorerTxUrl(chain, run.done.hash) ? <> <a className="underline" href={explorerTxUrl(chain, run.done.hash)!} target="_blank" rel="noreferrer">View transaction</a></> : null}</p>}
          {orders === null ? <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}><Progress step="Loading the feed" /></div> : rows.length === 0 ? (
            <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{onlyGood ? 'No order pays more than its gas right now.' : 'The feed is empty. Orders sent through the relayer feed on this chain show up here.'}</div>
          ) : (
            <ul className="space-y-3">
              {rows.map(({ o, ins, m }) => {
                const d = describe(o, sym, amt);
                const ready = ins?.status === 'ready';
                const losing = m.net !== null && m.net < 0n;
                const label = ready ? (losing ? 'Fee below gas' : 'Execute') : ins === undefined ? 'Checking' : ins.status === 'taken' ? 'Done' : ins.status === 'reserved' ? 'Another relayer' : ins.status === 'expired' ? 'Expiring' : 'Cannot run';
                return (
                  <li key={o.id} className={`${subCard} grid gap-3 p-4 sm:grid-cols-[1.6fr_.9fr_.9fr_.9fr_.6fr_150px] sm:items-center ${ins?.status === 'taken' ? 'opacity-55' : ''}`}>
                    <div className="min-w-0"><p className="flex items-center gap-2 truncate text-sm font-semibold"><span className="truncate">{d.title}</span>{onLedger.has(o.id) && <span title="This order is on the public Starknet ledger" className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[.14] bg-white/[.05] px-2 py-0.5 text-[10px] font-semibold text-[#d6d1e6]"><img src="/chains/starknet.svg" alt="" width={12} height={12} />Starknet ledger</span>}</p><p className="mt-0.5 truncate text-[11px] text-[#9d96b2]">{d.detail} · {shortHex(o.id, 4, 4)}{ins && ins.status !== 'ready' ? ` · ${ins.reason}` : ''}</p></div>
                    <div><p className="text-[10px] uppercase tracking-wide text-[#7d768f] sm:hidden">Fee you earn</p><p className="text-[13px] font-semibold text-[#a3f0a3]">{m.feeText}</p></div>
                    <div><p className="text-[10px] uppercase tracking-wide text-[#7d768f] sm:hidden">Est. gas</p><p className="text-[13px] text-[#9d96b2]">{m.gasText}</p></div>
                    <div><p className="text-[10px] uppercase tracking-wide text-[#7d768f] sm:hidden">Net</p><p className={`text-[13px] font-semibold ${m.net === null ? 'text-[#9d96b2]' : losing ? 'text-[#ff9b86]' : 'text-[#a3f0a3]'}`}>{m.netText}</p></div>
                    <p className="text-[13px] text-[#9d96b2]">{mins(o.deadline - now)}</p>
                    <button className={ready && !losing ? primaryBtn + ' !py-2.5 text-[13px]' : 'rounded-xl border border-white/[.1] bg-white/[.05] px-4 py-2.5 text-[13px] font-semibold text-[#9d96b2] disabled:cursor-not-allowed'} disabled={!ready || losing || run.busy || !link.address} title={!link.address && ready ? 'Connect a wallet to execute' : undefined} onClick={() => void execute(o)}>{busyId === o.id && run.busy ? 'Working…' : label}</button>
                  </li>
                );
              })}
            </ul>
          )}
          </>)}
          {tab === 'executed' && (history.length === 0 ? <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>No order has been executed on this chain in the last week.</div> : (
            <div>
              <ul className="space-y-2">
                {history.map((o) => {
                  const d = describe(o, sym, amt);
                  const url = o.reportedTx ? explorerTxUrl(chain, o.reportedTx) : null;
                  return (
                    <li key={o.id} className={`${subCard} flex flex-wrap items-center justify-between gap-2 px-4 py-3`}>
                      <div className="min-w-0"><p className="truncate text-[13px] font-semibold">{d.title}</p><p className="text-[12px] text-[#9d96b2]">{d.detail}</p></div>
                      <div className="flex items-center gap-3 text-[12px]">
                        <span className="rounded-full border border-[#a3f0a3]/30 bg-[#a3f0a3]/[.08] px-2.5 py-0.5 font-semibold text-[#a3f0a3]">Executed</span>
                        <span className="text-[#9d96b2]">{o.settledAt ? ago(o.settledAt, now) : ''}</span>
                        {url && <a className="underline" href={url} target="_blank" rel="noreferrer">View transaction</a>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {tab === 'open' && <p className="mt-4 text-[10px] leading-5 text-[#7d768f]">Before it asks your wallet, the page dry-runs the transaction and shows its real gas. If another relayer executes the order first, nothing is sent. You pay the gas up front; the fee reaches your wallet when the transaction succeeds, in the token the order pays it in.</p>}
        </>
      )}
    </div>
  );
}
