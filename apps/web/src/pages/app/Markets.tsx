import { Check, ChevronDown, Layers, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatAmount } from '../../lib/vault/format';
import { activeEvmChains, type EvmChainInfo } from '../../lib/evmChains';
import { listIndexedMarkets, type IndexedMarket } from '../../lib/vault/api';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { rememberTokens } from './data';
import { AddLiquidityDialog, ClaimFeesDialog, RemoveLiquidityDialog } from './LiquidityDialogs';
import { useAllPositions, type Market, type Position } from './markets';
import { ChainLogo, ChainPicker, NotDeployed, PageTitle, Progress, TokenLogo, codeClass, inputClass, primaryBtn, secondaryBtn, subCard, noticeError } from './kit';
import { shortHex } from '../../lib/vault/format';

type Pick = { kind: 'add' | 'remove' | 'claim'; market: Market } | null;


/** Opens the Swap page with this pair filled in. The tokens are added to the list so they can be picked. */
async function openSwap(ctx: AppCtx, m: Market) {
  for (const t of [m.pool.token0, m.pool.token1]) {
    if (t !== '0x0000000000000000000000000000000000000000') await ctx.view.addToken(t).catch(() => undefined);
  }
  try { window.sessionStorage.setItem('np-swap-pair', `${m.pool.token0},${m.pool.token1}`); } catch { /* optional */ }
  ctx.go('swap');
}

function MarketDialogs({ ctx, pick, onClose }: { ctx: AppCtx; pick: Pick; onClose: () => void }) {
  if (!pick) return null;
  const props = { ctx, market: pick.market, onClose };
  return pick.kind === 'add' ? <AddLiquidityDialog {...props} /> : pick.kind === 'remove' ? <RemoveLiquidityDialog {...props} /> : <ClaimFeesDialog {...props} />;
}

const marketHay = (m: IndexedMarket, chain: EvmChainInfo) => [
  `${m.symbol0}/${m.symbol1}`, `${m.symbol0}${m.symbol1}`, `${m.symbol1}${m.symbol0}`, m.name0, m.name1, m.token0, m.token1, m.poolId, chain.name, chain.id,
].join(' ').toLowerCase();

/** Every market on every chain from the API's database, refreshed in the background. No chain RPC is read for the list. */
function useIndexedMarkets() {
  const [rows, setRows] = useState<IndexedMarket[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => listIndexedMarkets().then((r) => { if (live) { setRows(r); setError(false); } }).catch(() => { if (live) setError(true); });
    void load();
    const id = window.setInterval(load, 20_000);
    window.addEventListener('np-markets-changed', load);
    return () => { live = false; window.clearInterval(id); window.removeEventListener('np-markets-changed', load); };
  }, []);
  return { rows, error };
}

/** One button that opens a scrollable list of every chain. Chains with markets come first, then the rest in the registry's order (largest first). */
function ChainFilter({ value, onChange, counts, total }: { value: number | null; onChange: (id: number | null) => void; counts: Map<number, number>; total: number }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const ordered = useMemo(() => [...activeEvmChains].map((c, i) => ({ c, i, n: counts.get(c.chainId) ?? 0 })).sort((x, y) => Number(y.n > 0) - Number(x.n > 0) || x.i - y.i), [counts]);
  const current = value === null ? null : activeEvmChains.find((c) => c.chainId === value) ?? null;
  const pick = (id: number | null) => { onChange(id); setOpen(false); };
  const row = 'flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[13px] font-semibold transition hover:bg-white/[.08]';
  return (
    <div ref={box} className="relative mb-4 inline-block w-full sm:w-[300px]">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl border border-white/[.16] bg-[#0b140f] px-3.5 py-3 text-left text-sm font-semibold text-[#e9e4f5] transition hover:border-white/[.32]">
        {current ? <ChainLogo chain={current} size={20} /> : <Layers size={18} className="shrink-0 text-[#9d96b2]" />}
        <span className="min-w-0 flex-1 truncate">{current ? current.name : 'All chains'}</span>
        <ChevronDown size={16} className={`shrink-0 text-[#9d96b2] transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="listbox" aria-label="Filter by chain" className="absolute left-0 right-0 top-full z-30 mt-2 max-h-[320px] overflow-y-auto rounded-xl border border-white/[.2] bg-[#0b140f] py-1.5 shadow-2xl">
          <button type="button" role="option" aria-selected={value === null} onClick={() => pick(null)} className={`${row} ${value === null ? 'text-[#ffad62]' : 'text-[#e9e4f5]'}`}>
            <Layers size={18} className="shrink-0" /><span className="flex-1">All chains</span><span className="text-[11px] font-normal text-[#8b8499]">{total}</span>{value === null && <Check size={15} />}
          </button>
          <div className="my-1 border-t border-white/[.1]" />
          {ordered.map(({ c, n }) => (
            <button key={c.chainId} type="button" role="option" aria-selected={value === c.chainId} onClick={() => pick(c.chainId)} className={`${row} ${value === c.chainId ? 'text-[#ffad62]' : n > 0 ? 'text-[#e9e4f5]' : 'text-[#8b8499]'}`}>
              <ChainLogo chain={c} size={20} /><span className="min-w-0 flex-1 truncate">{c.name}</span><span className="text-[11px] font-normal text-[#8b8499]">{n}</span>{value === c.chainId && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MarketsSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, markets: mk } = ctx;
  const { rows, error } = useIndexedMarkets();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<number | null>(null);
  const [pick, setPick] = useState<Pick>(null);
  const [wantLiquidity, setWantLiquidity] = useState<{ chainId: number; poolId: string } | null>(null);

  const chainOf = (id: number) => activeEvmChains.find((c) => c.chainId === id);
  const all = useMemo(() => (rows ?? []).flatMap((m) => { const c = chainOf(m.chainId); return c ? [{ m, c }] : []; }), [rows]);
  const counts = useMemo(() => { const n = new Map<number, number>(); for (const r of all) n.set(r.c.chainId, (n.get(r.c.chainId) ?? 0) + 1); return n; }, [all]);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const compact = term.replace(/[\s/]/g, '');
    return all
      .filter((r) => only === null || r.c.chainId === only)
      .filter((r) => !term || marketHay(r.m, r.c).includes(term) || (compact && marketHay(r.m, r.c).includes(compact)))
      .sort((x, y) => y.m.createdAt - x.m.createdAt);
  }, [all, q, only]);

  // Liquidity actions work on the chain the market lives on: switch there, then open the dialog once that chain's markets have loaded.
  useEffect(() => {
    if (!wantLiquidity || chain.chainId !== wantLiquidity.chainId) return;
    const m = mk.markets.find((x) => x.pool.id.toLowerCase() === wantLiquidity.poolId.toLowerCase());
    if (m) { setPick({ kind: 'add', market: m }); setWantLiquidity(null); }
  }, [wantLiquidity, chain.chainId, mk.markets]);

  const swap = (r: { m: IndexedMarket; c: EvmChainInfo }) => {
    rememberTokens(r.c.chainId, [r.m.token0, r.m.token1]);
    try { window.sessionStorage.setItem('np-swap-pair', `${r.m.token0},${r.m.token1}`); } catch { /* optional */ }
    setChain(r.c);
    ctx.go('swap');
  };
  const liquidity = (r: { m: IndexedMarket; c: EvmChainInfo }) => { setWantLiquidity({ chainId: r.c.chainId, poolId: r.m.poolId }); if (chain.chainId !== r.c.chainId) setChain(r.c); };

  return (
    <div>
      <PageTitle title="Shadow pools" subtitle="Token pairs anyone can create and trade from a shadow account, on every chain." action={<button className={primaryBtn} onClick={() => ctx.open('create-market')}>Create pool</button>} />
      <div className="relative mb-4"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b8499]" /><input className={`${inputClass} pl-10`} placeholder="Search by name, symbol or contract" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" spellCheck={false} /></div>
      <ChainFilter value={only} onChange={setOnly} counts={counts} total={all.length} />
      {error && rows === null && <p className={noticeError}>Could not load the pool list. Trying again.</p>}
      <ul className="space-y-3">
        {list.map(({ m, c }) => {
          return (
            <li key={`${m.chainId}:${m.poolId}`} className={`${subCard} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
              <div className="flex flex-1 items-center gap-3">
                <TokenLogo symbol={m.symbol0} address={m.token0} chain={c} size={28} /><TokenLogo symbol={m.symbol1} address={m.token1} chain={c} size={28} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{m.symbol0} / {m.symbol1}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-[10px] text-[#8b8499]"><ChainLogo chain={c} size={13} />{c.name}</p>
                  <p className="truncate text-[10px] text-[#7d768f]">{m.name0} / {m.name1}</p>
                </div>
              </div>
              <div className="flex gap-2"><button className={primaryBtn + ' !py-2'} onClick={() => swap({ m, c })}>Swap</button><button className={secondaryBtn + ' !py-2'} onClick={() => liquidity({ m, c })}>Add liquidity</button></div>
            </li>
          );
        })}
        {rows === null && !error && <li><Progress step="Loading pools" /></li>}
        {rows !== null && list.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{q || only !== null ? 'No pool matches.' : 'No pools yet. Create the first one.'}</li>}
      </ul>
      <p className="mt-5 text-[10px] leading-5 text-[#7d768f]">Market prices come from trades, not from an oracle. A new or thin pool can sit far from the real price until traders move it. The swap page warns you when a pool gives a poor price and offers the aggregator instead.</p>
      <MarketDialogs ctx={ctx} pick={pick} onClose={() => setPick(null)} />
    </div>
  );
}

export function LiquiditySection({ ctx }: { ctx: AppCtx }) {
  const { account, chain, setChain, markets: mk } = ctx;
  const [pick, setPick] = useState<Pick>(null);
  const [only, setOnly] = useState<number | null>(null);
  const [want, setWant] = useState<{ chainId: number; poolId: string; kind: 'add' | 'remove' | 'claim' } | null>(null);
  const { positions, loading } = useAllPositions(account?.accountId ?? null);

  const counts = useMemo(() => { const n = new Map<number, number>(); for (const p of positions) n.set(p.chain.chainId, (n.get(p.chain.chainId) ?? 0) + 1); return n; }, [positions]);
  const list = useMemo(() => positions.filter((p) => only === null || p.chain.chainId === only), [positions, only]);

  // Actions work on the chain the pool lives on: switch there, then open the dialog once that chain's markets have loaded.
  useEffect(() => {
    if (!want || chain.chainId !== want.chainId) return;
    const m = mk.markets.find((x) => x.pool.id.toLowerCase() === want.poolId.toLowerCase());
    if (m) { setPick({ kind: want.kind, market: m }); setWant(null); }
  }, [want, chain.chainId, mk.markets]);
  const act = (p: Position, kind: 'add' | 'remove' | 'claim') => { setWant({ chainId: p.chain.chainId, poolId: p.market.pool.id, kind }); if (chain.chainId !== p.chain.chainId) setChain(p.chain); };

  if (!account) return <div><PageTitle title="Liquidity" /><AccountGate ctx={ctx} /></div>;
  return (
    <div>
      <PageTitle title="Liquidity" subtitle="Your positions in shadow pools, from your vault balance." action={<button className={secondaryBtn} onClick={() => ctx.go('markets')}>Browse pools</button>} />
      <ChainFilter value={only} onChange={setOnly} counts={counts} total={positions.length} />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <ul className="space-y-4">
          {list.map((p) => {
            const { chain: c, market: m } = p;
            const isCreator = m.pool.creator.toLowerCase() === account.accountId.toLowerCase();
            const share = m.pool.totalShares > 0n ? Number((m.shares * 1_000_000n) / m.pool.totalShares) / 10_000 : 0;
            const v0 = m.pool.totalShares > 0n ? (m.shares * m.pool.reserve0) / m.pool.totalShares : 0n, v1 = m.pool.totalShares > 0n ? (m.shares * m.pool.reserve1) / m.pool.totalShares : 0n;
            return (
              <li key={`${c.chainId}:${m.pool.id}`} className={`${subCard} p-5 sm:p-6`}>
                <div className="flex items-center gap-3"><TokenLogo symbol={m.meta0.symbol} address={m.meta0.address} chain={c} size={30} /><TokenLogo symbol={m.meta1.symbol} address={m.meta1.address} chain={c} size={30} /><span className="np-display text-lg font-semibold">{m.meta0.symbol} / {m.meta1.symbol}</span><span className="ml-auto flex items-center gap-2 text-[11px] text-[#8b8499]"><ChainLogo chain={c} size={16} />{c.name}</span></div>
                <div className="mt-4 space-y-2 text-[12px]">
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Your share</span><span>{share.toFixed(share < 1 ? 3 : 2)}% of the pool</span></p>
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Worth now</span><span>{formatAmount(v0, m.meta0.decimals)} {m.meta0.symbol} + {formatAmount(v1, m.meta1.decimals)} {m.meta1.symbol}</span></p>
                  {isCreator && <p className="flex justify-between"><span className="text-[#9d96b2]">Creator fees to claim</span><span>{formatAmount(m.pool.owed0, m.meta0.decimals)} {m.meta0.symbol} + {formatAmount(m.pool.owed1, m.meta1.decimals)} {m.meta1.symbol}</span></p>}
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Pool</span><span className={codeClass}>{shortHex(m.pool.id, 8, 6)}</span></p>
                </div>
                <div className="mt-5 flex flex-wrap gap-3"><button className={primaryBtn} onClick={() => act(p, 'add')}>Add liquidity</button><button className={secondaryBtn} disabled={m.shares === 0n} onClick={() => act(p, 'remove')}>Remove</button>{isCreator && <button className={secondaryBtn} disabled={m.pool.owed0 === 0n && m.pool.owed1 === 0n} onClick={() => act(p, 'claim')}>Claim fees</button>}</div>
              </li>
            );
          })}
          {loading && positions.length === 0 && <li><Progress step="Loading positions" /></li>}
          {!loading && list.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{only === null ? 'No liquidity positions on any chain yet.' : `No liquidity positions on ${activeEvmChains.find((c) => c.chainId === only)?.name ?? 'this chain'} yet.`} Pick a pool to add liquidity.</li>}
        </ul>
        <div className={`${subCard} p-6 text-[11px] leading-6 text-[#9d96b2]`}><b className="text-[#e9e4f5]">How fees work.</b> Each pool swap pays a 1% fee from the output: 10% to the pool creator, 70% to liquidity providers, 20% to the treasury. The 70% stays in the pool, so your shares are worth more over time.<p className="mt-3"><b className="text-[#e9e4f5]">Risk.</b> Liquidity carries price risk. The vault never sets a price.</p></div>
      </div>
      <MarketDialogs ctx={ctx} pick={pick} onClose={() => setPick(null)} />
    </div>
  );
}
