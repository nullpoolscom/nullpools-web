import { ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Layers, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EvmChainInfo } from '../../lib/evmChains';
import { formatAmount } from '../../lib/vault/format';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { useVaultView } from './data';
import { ChainLogo, PageTitle, Progress, QuickButton, TokenLogo, subCard } from './kit';

function ChainBalances({ chain, ctx, refreshKey }: { chain: EvmChainInfo; ctx: AppCtx; refreshKey: number }) {
  const view = useVaultView(chain, ctx.account?.accountId ?? null, undefined);
  // The refresh button in the page header bumps refreshKey; every chain card reads its balances again.
  useEffect(() => { if (refreshKey > 0) view.refresh(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = view.tokens.filter((t) => (view.vault[t.address.toLowerCase()] ?? 0n) > 0n);
  return (
    <div className={`${subCard} p-4`}>
      <div className="flex items-center gap-3"><ChainLogo chain={chain} size={26} /><p className="flex-1 text-sm font-semibold">{chain.name}</p>{view.loading && <span className="text-[10px] text-[#7d768f]">Loading…</span>}</div>
      {view.error ? <p className="mt-3 text-[11px] text-[#9d8f86]">{view.error}</p> : !chain.vault ? <p className="mt-3 text-[11px] text-[#8b8499]">Vault not deployed yet.</p> : rows.length === 0 ? <p className="mt-3 text-[11px] text-[#8b8499]">Nothing here yet.</p> : (
        <ul className="mt-3 space-y-2">{rows.map((t) => <li key={t.address} className="flex items-center gap-2.5 text-[12px]"><TokenLogo symbol={t.symbol} address={t.address} chain={chain} size={22} /><span className="flex-1 font-semibold">{t.symbol}</span><span className="tabular-nums">{formatAmount(view.vault[t.address.toLowerCase()] ?? 0n, t.decimals)}</span></li>)}</ul>
      )}
    </div>
  );
}

export default function Overview({ ctx }: { ctx: AppCtx }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const refresh = () => {
    setRefreshKey((k) => k + 1);
    setSpinning(true);
    window.setTimeout(() => setSpinning(false), 900);
  };
  if (!ctx.account) return <div><PageTitle title="Overview" subtitle="Your balances across every chain, in one account." /><AccountGate ctx={ctx} /></div>;
  return (
    <div>
      <PageTitle title="Overview" subtitle="Your ledger balances on every deployed chain, held by one shadow account." action={<div className="flex flex-wrap gap-2.5"><QuickButton hot onClick={() => ctx.open('deposit')} icon={<ArrowDownToLine size={15} />} label="Deposit" /><QuickButton onClick={() => ctx.go('swap')} icon={<ArrowLeftRight size={15} />} label="Swap" /><QuickButton onClick={() => ctx.open('withdraw')} icon={<ArrowUpFromLine size={15} />} label="Withdraw" /><button type="button" onClick={refresh} aria-label="Refresh balances" title="Refresh balances" className="inline-flex items-center justify-center rounded-xl border border-white/[.12] bg-white/[.04] px-3 py-2.5 text-[#e8e1ff] transition hover:bg-white/[.08]"><RefreshCw size={15} className={spinning ? 'animate-spin' : ''} /></button></div>} />
      {ctx.activation.active.length > 0
        ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{ctx.activation.active.map((c) => <ChainBalances key={c.id} chain={c} ctx={ctx} refreshKey={refreshKey} />)}</div>
        : <div className={`${subCard} p-5 text-[12px] leading-6 text-[#9d96b2]`}>{Object.values(ctx.activation.status).some((s) => s === 'checking') ? <Progress step="Looking for the pool on every chain" /> : <>The pool is not deployed on any chain yet. <button className="font-semibold text-[#cdbdff] underline underline-offset-4" onClick={() => ctx.go('chains')}>Deploy a chain</button> to start.</>}</div>}
      {ctx.activation.active.length > 0 && <p className="mt-3 text-[11px] text-[#7d768f]">Showing chains where the pool is deployed. <button className="underline underline-offset-4 hover:text-white" onClick={() => ctx.go('chains')}>See all chains</button></p>}
      <button onClick={() => ctx.go('markets')} className={`${subCard} mt-5 flex w-full items-center gap-4 p-5 text-left transition hover:bg-white/[.05]`}><Layers size={20} className="text-[#a78bfa]" /><span><span className="block text-sm font-semibold">Explore shadow markets</span><span className="block text-[11px] text-[#8b8499]">Preview of how markets will look once liquidity goes live.</span></span></button>
    </div>
  );
}
