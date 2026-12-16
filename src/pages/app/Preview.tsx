import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { activeEvmChains } from '../../lib/evmChains';
import type { AppCtx } from './ctx';
import { ChainLogo, DetailRow, PageTitle, PreviewBanner, TokenLogo, codeClass, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';

interface Sample { id: string; chain: string; a: string; b: string; price: string; tvl: string; vol: string; apr: string; creator: string }
const SAMPLES: Sample[] = [
  { id: 's1', chain: 'base', a: 'ETH', b: 'USDC', price: '1 ETH = 3,000 USDC', tvl: '$1.20M', vol: '$310K', apr: '14.2%', creator: '0x7a…c3' },
  { id: 's2', chain: 'ethereum', a: 'WBTC', b: 'USDT', price: '1 WBTC = 90,000 USDT', tvl: '$820K', vol: '$150K', apr: '9.8%', creator: '0x12…9f' },
  { id: 's3', chain: 'bnb', a: 'BNB', b: 'USDT', price: '1 BNB = 650 USDT', tvl: '$410K', vol: '$96K', apr: '11.4%', creator: '0xb0…44' },
];

export function LiquiditySection({ ctx }: { ctx: AppCtx }) {
  return (
    <div>
      <PageTitle title="Liquidity" subtitle="Provide liquidity to shadow markets from your vault balance, and claim the fees it earns." />
      <PreviewBanner>The liquidity contract is not deployed yet, so nothing here can be used. The numbers below are examples.</PreviewBanner>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <div className={`${subCard} p-6`}>
          <p className="text-[10px] font-semibold text-[#8f889f]">Example position</p>
          <div className="mt-3 flex items-center gap-3"><TokenLogo symbol="ETH" size={30} /><TokenLogo symbol="USDC" size={30} /><span className="np-display text-lg font-semibold">ETH / USDC</span></div>
          <div className="mt-5 space-y-2.5"><DetailRow label="Your share" value="0.42% of pool" /><DetailRow label="Range" value="Full range" /><DetailRow label="Unclaimed fees" value="0.0031 ETH · 9.2 USDC" /></div>
          <div className="mt-6 flex flex-wrap gap-3"><button className={primaryBtn} disabled>Add liquidity</button><button className={secondaryBtn} disabled>Remove</button><button className={secondaryBtn} disabled>Claim fees</button></div>
        </div>
        <div className={`${subCard} p-6 text-[11px] leading-6 text-[#9d96b2]`}><b className="text-[#e9e4f5]">Planned fee split.</b> Each swap pays a 1% output fee: 50% to the market creator, 30% to liquidity providers, 20% to the treasury. This is a design, not final.</div>
      </div>
      <button className="mt-5 text-[12px] text-[#b5aecb] underline underline-offset-4" onClick={() => ctx.go('markets')}>See sample markets</button>
    </div>
  );
}

export function MarketsSection({ ctx }: { ctx: AppCtx }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Sample | null>(null);
  const list = useMemo(() => SAMPLES.filter((s) => `${s.a}${s.b}`.toLowerCase().includes(q.trim().toLowerCase().replace(/[\s/]/g, ''))), [q]);
  const chainOf = (s: Sample) => activeEvmChains.find((c) => c.id === s.chain) ?? activeEvmChains[0]!;
  return (
    <div>
      <PageTitle title="Shadow markets" subtitle="Token pairs that anyone will be able to create and trade from a shadow account." action={<button className={primaryBtn} onClick={() => ctx.open('create-market')}>Create market</button>} />
      <PreviewBanner>No markets exist yet. These are sample rows to show the layout. Swap works today with the router on the Swap page. Add LP opens once the liquidity contract is live.</PreviewBanner>
      {sel ? (
        <div className={`${subCard} p-6`}>
          <button className="mb-4 text-[11px] text-[#b5aecb] underline underline-offset-4" onClick={() => setSel(null)}>Back to list</button>
          <div className="flex items-center gap-3"><TokenLogo symbol={sel.a} size={32} /><TokenLogo symbol={sel.b} size={32} /><h2 className="np-display text-xl font-semibold">{sel.a} / {sel.b}</h2><span className="flex items-center gap-1.5 text-[11px] text-[#9d96b2]"><ChainLogo chain={chainOf(sel)} size={16} />{chainOf(sel).name}</span></div>
          <div className="mt-5 grid gap-6 sm:grid-cols-2"><div className="space-y-2.5"><DetailRow label="Price" value={sel.price} /><DetailRow label="Liquidity" value={sel.tvl} /><DetailRow label="24h volume" value={sel.vol} /></div><div className="space-y-2.5"><DetailRow label="Fee APR" value={sel.apr} /><DetailRow label="Creator" value={<span className={codeClass}>{sel.creator}</span>} /><DetailRow label="Output fee" value="1%" /></div></div>
          <div className="mt-6 flex gap-3"><button className={primaryBtn} onClick={() => ctx.go('swap')}>Swap</button><button className={secondaryBtn} disabled title="The liquidity contract is not deployed yet">Add LP</button></div>
        </div>
      ) : (
        <>
          <div className="relative mb-4"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b8499]" /><input className={`${inputClass} pl-10`} placeholder="Search a token pair" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search markets" /></div>
          <ul className="space-y-3">{list.map((s) => (
            <li key={s.id} className={`${subCard} flex flex-col gap-3 p-4 sm:flex-row sm:items-center`}>
              <button className="flex flex-1 items-center gap-3 text-left" onClick={() => setSel(s)}><TokenLogo symbol={s.a} size={28} /><TokenLogo symbol={s.b} size={28} /><span><span className="block text-sm font-semibold">{s.a} / {s.b}</span><span className="flex items-center gap-1.5 text-[10px] text-[#8b8499]"><ChainLogo chain={chainOf(s)} size={13} />{chainOf(s).name} · TVL {s.tvl}</span></span></button>
              <div className="flex gap-2"><button className={primaryBtn + ' !py-2'} onClick={() => ctx.go('swap')}>Swap</button><button className={secondaryBtn + ' !py-2'} disabled title="The liquidity contract is not deployed yet">Add LP</button></div>
            </li>))}
            {list.length === 0 && <li className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>No sample pair matches.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
