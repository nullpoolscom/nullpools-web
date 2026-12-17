import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatAmount } from '../../lib/vault/format';
import { activeEvmChains, type EvmChainInfo } from '../../lib/evmChains';
import { listIndexedMarkets, type IndexedMarket } from '../../lib/vault/api';
import { spotPrice } from '../../lib/vault/pools';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { rememberTokens } from './data';
import { AddLiquidityDialog, ClaimFeesDialog, RemoveLiquidityDialog } from './LiquidityDialogs';
import type { Market } from './markets';
import { ChainLogo, ChainPicker, NotDeployed, PageTitle, Progress, TokenLogo, codeClass, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';
import { shortHex } from '../../lib/vault/format';

type Pick = { kind: 'add' | 'remove' | 'claim'; market: Market } | null;

const fmtPrice = (n: number) => (n === 0 ? '—' : n >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : n.toPrecision(4).replace(/\.?0+$/, ''));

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
      .sort((x, y) => Number(BigInt(y.m.reserve0) > BigInt(x.m.reserve0)) - Number(BigInt(y.m.reserve0) < BigInt(x.m.reserve0)) || y.m.createdAt - x.m.createdAt);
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
      <PageTitle title="Shadow markets" subtitle="Token pairs anyone can create and trade from a shadow account, on every chain." action={<button className={primaryBtn} onClick={() => ctx.open('create-market')}>Create market</button>} />
      <div className="relative mb-4"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b8499]" /><input className={`${inputClass} pl-10`} placeholder="Search by name, symbol or contract" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" spellCheck={false} /></div>
      {counts.size > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by chain">
          <button type="button" aria-pressed={only === null} onClick={() => setOnly(null)} className={`rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition ${only === null ? 'border-[#ff812c]/50 bg-[#ff812c]/[.12] text-[#ffad62]' : 'border-white/[.16] text-[#cfc8e4] hover:border-white/[.32]'}`}>All chains {all.length}</button>
          {[...counts.entries()].map(([id, n]) => { const c = chainOf(id)!; return (
            <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(only === id ? null : id)} className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition ${only === id ? 'border-[#ff812c]/50 bg-[#ff812c]/[.12] text-[#ffad62]' : 'border-white/[.16] text-[#cfc8e4] hover:border-white/[.32]'}`}><ChainLogo chain={c} size={14} />{c.name} {n}</button>
          ); })}
        </div>
      )}
      {error && rows === null && <p className="mb-3 text-[12px] text-[#ff9b86]">Could not load the market list. Trying again.</p>}
      <ul className="space-y-3">
        {list.map(({ m, c }) => {
          const d0 = m.decimals0, d1 = m.decimals1;
          const r0 = BigInt(m.reserve0), r1 = BigInt(m.reserve1);
          const price = r0 === 0n ? 0 : (Number(r1) / 10 ** d1) / (Number(r0) / 10 ** d0);
          return (
            <li key={`${m.chainId}:${m.poolId}`} className={`${subCard} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
              <div className="flex flex-1 items-center gap-3">
                <TokenLogo symbol={m.symbol0} address={m.token0} chain={c} size={28} /><TokenLogo symbol={m.symbol1} address={m.token1} chain={c} size={28} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{m.symbol0} / {m.symbol1}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-[10px] text-[#8b8499]"><ChainLogo chain={c} size={13} />{c.name} · 1 {m.symbol0} = {fmtPrice(price)} {m.symbol1}</p>
                  <p className="truncate text-[10px] text-[#7d768f]">{m.name0} / {m.name1}</p>
                </div>
              </div>
              <p className="text-[11px] text-[#9d96b2]">{formatAmount(r0, d0)} {m.symbol0} + {formatAmount(r1, d1)} {m.symbol1}</p>
              <div className="flex gap-2"><button className={primaryBtn + ' !py-2'} onClick={() => swap({ m, c })}>Swap</button><button className={secondaryBtn + ' !py-2'} onClick={() => liquidity({ m, c })}>Add liquidity</button></div>
            </li>
          );
        })}
        {rows === null && !error && <li><Progress step="Loading markets" /></li>}
        {rows !== null && list.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{q || only !== null ? 'No market matches.' : 'No markets yet. Create the first one.'}</li>}
      </ul>
      <p className="mt-5 text-[10px] leading-5 text-[#7d768f]">Market prices come from trades, not from an oracle. A new or thin market can sit far from the real price until traders move it. Check the price before you swap or add liquidity. Reserves are refreshed every couple of minutes.</p>
      <MarketDialogs ctx={ctx} pick={pick} onClose={() => setPick(null)} />
    </div>
  );
}

export function LiquiditySection({ ctx }: { ctx: AppCtx }) {
  const { account, chain, setChain, markets: mk } = ctx;
  const [pick, setPick] = useState<Pick>(null);
  const mine = useMemo(() => mk.markets.filter((m) => m.shares > 0n || (account && m.pool.creator.toLowerCase() === account.accountId.toLowerCase() && (m.pool.owed0 > 0n || m.pool.owed1 > 0n))), [mk.markets, account]);
  if (!account) return <div><PageTitle title="Liquidity" /><AccountGate ctx={ctx} /></div>;
  return (
    <div>
      <PageTitle title="Liquidity" subtitle="Your positions in shadow markets, from your vault balance." action={<button className={secondaryBtn} onClick={() => ctx.go('markets')}>Browse markets</button>} />
      <div className="mb-4 max-w-[260px]"><ChainPicker label="" value={chain} onChange={setChain} /></div>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <ul className="space-y-4">
          {mine.map((m) => {
            const isCreator = m.pool.creator.toLowerCase() === account.accountId.toLowerCase();
            const share = m.pool.totalShares > 0n ? Number((m.shares * 1_000_000n) / m.pool.totalShares) / 10_000 : 0;
            const v0 = (m.shares * m.pool.reserve0) / m.pool.totalShares, v1 = (m.shares * m.pool.reserve1) / m.pool.totalShares;
            return (
              <li key={m.pool.id} className={`${subCard} p-5 sm:p-6`}>
                <div className="flex items-center gap-3"><TokenLogo symbol={m.meta0.symbol} address={m.meta0.address} chain={chain} size={30} /><TokenLogo symbol={m.meta1.symbol} address={m.meta1.address} chain={chain} size={30} /><span className="np-display text-lg font-semibold">{m.meta0.symbol} / {m.meta1.symbol}</span></div>
                <div className="mt-4 space-y-2 text-[12px]">
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Your share</span><span>{share.toFixed(share < 1 ? 3 : 2)}% of the pool</span></p>
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Worth now</span><span>{formatAmount(v0, m.meta0.decimals)} {m.meta0.symbol} + {formatAmount(v1, m.meta1.decimals)} {m.meta1.symbol}</span></p>
                  {isCreator && <p className="flex justify-between"><span className="text-[#9d96b2]">Creator fees to claim</span><span>{formatAmount(m.pool.owed0, m.meta0.decimals)} {m.meta0.symbol} + {formatAmount(m.pool.owed1, m.meta1.decimals)} {m.meta1.symbol}</span></p>}
                  <p className="flex justify-between"><span className="text-[#9d96b2]">Pool</span><span className={codeClass}>{shortHex(m.pool.id, 8, 6)}</span></p>
                </div>
                <div className="mt-5 flex flex-wrap gap-3"><button className={primaryBtn} onClick={() => setPick({ kind: 'add', market: m })}>Add liquidity</button><button className={secondaryBtn} disabled={m.shares === 0n} onClick={() => setPick({ kind: 'remove', market: m })}>Remove</button>{isCreator && <button className={secondaryBtn} disabled={m.pool.owed0 === 0n && m.pool.owed1 === 0n} onClick={() => setPick({ kind: 'claim', market: m })}>Claim fees</button>}</div>
              </li>
            );
          })}
          {mk.loading && mine.length === 0 && <li><Progress step="Loading positions" /></li>}
          {!mk.loading && mine.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>No liquidity positions on {chain.name} yet. Pick a market to add liquidity.</li>}
        </ul>
        <div className={`${subCard} p-6 text-[11px] leading-6 text-[#9d96b2]`}><b className="text-[#e9e4f5]">How fees work.</b> Each pool swap pays a 1% fee from the output: 10% to the market creator, 70% to liquidity providers, 20% to the treasury. The 70% stays in the pool, so your shares are worth more over time.<p className="mt-3"><b className="text-[#e9e4f5]">Risk.</b> Liquidity carries price risk. The vault never sets a price.</p></div>
      </div>
      <MarketDialogs ctx={ctx} pick={pick} onClose={() => setPick(null)} />
    </div>
  );
}
