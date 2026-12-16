import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { formatAmount } from '../../lib/vault/format';
import { readPool, spotPrice } from '../../lib/vault/pools';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { publicClientFor } from './data';
import { AddLiquidityDialog, ClaimFeesDialog, RemoveLiquidityDialog } from './LiquidityDialogs';
import type { Market } from './markets';
import { ChainLogo, ChainPicker, PageTitle, Spinner, TokenLogo, codeClass, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';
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

export function MarketsSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, markets: mk } = ctx;
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<Pick>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [finding, setFinding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const list = useMemo(() => mk.markets.filter((m) => `${m.meta0.symbol}${m.meta1.symbol}`.toLowerCase().includes(q.trim().toLowerCase().replace(/[\s/]/g, ''))), [mk.markets, q]);

  const find = async () => {
    setNote(null); setFinding(true);
    try {
      const pub = publicClientFor(chain);
      if (!pub || !chain.vault || !isAddress(a.trim(), { strict: false }) || !isAddress(b.trim(), { strict: false })) throw new Error('Paste two valid token addresses (use 0x000…000 for the native coin).');
      const pool = await readPool(pub, chain.vault, a.trim() as Address, b.trim() as Address);
      if (!pool) { setNote('No market exists for this pair yet. You can create it.'); return; }
      mk.remember(pool.token0, pool.token1);
      setNote('Market found and added to the list.');
    } catch (e) { setNote(e instanceof Error ? e.message.split('\n')[0] ?? 'Could not check that pair.' : 'Could not check that pair.'); } finally { setFinding(false); }
  };

  return (
    <div>
      <PageTitle title="Shadow markets" subtitle="Token pairs anyone can create and trade from a shadow account." action={<button className={primaryBtn} onClick={() => ctx.open('create-market')}>Create market</button>} />
      <div className="mb-4 max-w-[260px]"><ChainPicker label="" value={chain} onChange={setChain} /></div>
      {!chain.vault ? <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>The vault is not deployed on {chain.name} yet.</div> : (
        <>
          <div className="relative mb-4"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b8499]" /><input className={`${inputClass} pl-10`} placeholder="Search a token pair" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" /></div>
          {mk.error && <p className="mb-3 text-[12px] text-[#ff9b86]">{mk.error}</p>}
          <ul className="space-y-3">
            {list.map((m) => (
              <li key={m.pool.id} className={`${subCard} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
                <div className="flex flex-1 items-center gap-3"><TokenLogo symbol={m.meta0.symbol} chain={chain} size={28} /><TokenLogo symbol={m.meta1.symbol} chain={chain} size={28} />
                  <div className="min-w-0"><p className="text-sm font-semibold">{m.meta0.symbol} / {m.meta1.symbol}</p>
                    <p className="flex flex-wrap items-center gap-x-2 text-[10px] text-[#8b8499]"><ChainLogo chain={chain} size={13} />{chain.name} · 1 {m.meta0.symbol} = {fmtPrice(spotPrice(m.pool, m.meta0.decimals, m.meta1.decimals))} {m.meta1.symbol}</p></div></div>
                <p className="text-[11px] text-[#9d96b2]">{formatAmount(m.pool.reserve0, m.meta0.decimals)} {m.meta0.symbol} + {formatAmount(m.pool.reserve1, m.meta1.decimals)} {m.meta1.symbol}</p>
                <div className="flex gap-2"><button className={primaryBtn + ' !py-2'} onClick={() => void openSwap(ctx, m)}>Swap</button><button className={secondaryBtn + ' !py-2'} onClick={() => setPick({ kind: 'add', market: m })}>Add liquidity</button></div>
              </li>))}
            {mk.loading && list.length === 0 && <li className={`${subCard} flex items-center justify-center gap-2 p-8 text-sm text-[#8b8499]`}><Spinner />Loading markets…</li>}
            {!mk.loading && list.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{q ? 'No market matches.' : `No markets on ${chain.name} yet. Create the first one.`}</li>}
          </ul>
          <details className={`${subCard} mt-5 p-4 text-[12px]`}><summary className="cursor-pointer text-[#b5aecb]">Look up a pair by token address</summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input className={inputClass} placeholder="Token A 0x…" value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} /><input className={inputClass} placeholder="Token B 0x…" value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} /><button className={secondaryBtn} disabled={finding} onClick={() => void find()}>{finding ? <Spinner /> : 'Check'}</button></div>
            {note && <p className="mt-2 text-[#cfc8e4]">{note}</p>}
          </details>
          <p className="mt-5 text-[10px] leading-5 text-[#7d768f]">Market prices come from trades, not from an oracle. A new or thin market can sit far from the real price until traders move it. Check the price before you swap or add liquidity.</p>
        </>
      )}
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
                <div className="flex items-center gap-3"><TokenLogo symbol={m.meta0.symbol} chain={chain} size={30} /><TokenLogo symbol={m.meta1.symbol} chain={chain} size={30} /><span className="np-display text-lg font-semibold">{m.meta0.symbol} / {m.meta1.symbol}</span></div>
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
          {mk.loading && mine.length === 0 && <li className={`${subCard} flex items-center justify-center gap-2 p-8 text-sm text-[#8b8499]`}><Spinner />Loading positions…</li>}
          {!mk.loading && mine.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>No liquidity positions on {chain.name} yet. Pick a market to add liquidity.</li>}
        </ul>
        <div className={`${subCard} p-6 text-[11px] leading-6 text-[#9d96b2]`}><b className="text-[#e9e4f5]">How fees work.</b> Each pool swap pays a 1% fee from the output: 50% to the market creator, 30% to liquidity providers, 20% to the treasury. The 30% stays in the pool, so your shares are worth more over time.<p className="mt-3"><b className="text-[#e9e4f5]">Risk.</b> Liquidity carries price risk. The vault never sets a price, and contracts are unaudited.</p></div>
      </div>
      <MarketDialogs ctx={ctx} pick={pick} onClose={() => setPick(null)} />
    </div>
  );
}
