import { AnimatePresence } from 'framer-motion';
import { Activity, ArrowLeftRight, Droplets, Globe, KeyRound, LayoutDashboard, Lock, Menu, Radio, Store, UserRound, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { activeEvmChains, starknetLedger, type EvmChainInfo } from '../../lib/evmChains';
import { useStarknetWallet } from '../../lib/starknet/ledgerWallet';
import { shortHex } from '../../lib/vault/format';
import AccountSection from './AccountSection';
import ActivateChainDialog from './ActivateChainDialog';
import { ActivationContext, useActivation } from './activation';
import ChainsSection from './ChainsSection';
import './app.css';
import CreateMarketDialog from './CreateMarketDialog';
import type { AppCtx, DialogKind, Section } from './ctx';
import { useVaultView, type WalletLink } from './data';
import { DepositDialog, WithdrawDialog } from './Dialogs';
import PrivateRouteDialog from './PrivateRouteDialog';
import TransferDepositDialog from './TransferDepositDialog';
import { useMarkets } from './markets';
import FeedSection from './FeedSection';
import OrdersSection from './OrdersSection';
import Overview from './Overview';
import { LiquiditySection, MarketsSection } from './Markets';
import SwapSection from './SwapSection';
import { useShadowAccount } from './useShadowAccount';
import { noticeWarn } from './kit';

const NAV: { id: Section; label: string; icon: ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'swap', label: 'Swap', icon: <ArrowLeftRight size={17} /> },
  { id: 'liquidity', label: 'Liquidity', icon: <Droplets size={17} /> },
  { id: 'markets', label: 'Shadow pools', icon: <Store size={17} /> },
  { id: 'orders', label: 'Orders', icon: <Activity size={17} /> },
  { id: 'feed', label: 'Feed', icon: <Radio size={17} /> },
  { id: 'chains', label: 'Chains', icon: <Globe size={17} /> },
  { id: 'account', label: 'Account', icon: <KeyRound size={17} /> },
];

function initialSection(): Section {
  const raw = window.location.hash.replace('#', '');
  const h = (raw === 'network' ? 'feed' : raw) as Section; // the old Network page lives on as the Feed
  return NAV.some((n) => n.id === h) ? h : 'overview';
}

const LEDGER_URL = `${starknetLedger.explorerUrl}/contract/${starknetLedger.address ?? '0x02e783bb4048cc218c921ad426f479ebf3b29c6091e1cc32b00e93f537d688e1'}#events`;

/** One row of chain logos: chains with a live vault stay pinned and lit at the left, the rest move left past them, and the Starknet ledger mark sits at the right end (links to the contract). A chain jumps to the pinned group once it is activated. */
function ChainTicker({ activation, className = '' }: { activation: { of: (c: EvmChainInfo) => string }; className?: string }) {
  const live = activeEvmChains.filter((c) => activation.of(c) === 'active');
  const rest = activeEvmChains.filter((c) => activation.of(c) !== 'active');
  return (
    <div className={`flex min-w-0 items-center gap-3 ${className}`}>
      <ul className="np-pin" aria-label="Chains with a live vault">
        {live.map((c) => <li key={c.id} className="is-live" title={c.name}><img src={c.logo} alt={c.name} /></li>)}
      </ul>
      {rest.length > 0 && (
        <div className="np-ticker min-w-0 flex-1" aria-hidden="true">
          <ul className="np-ticker-track">
            {[0, 1].map((copy) => rest.map((c) => (
              <li key={`${copy}-${c.id}`}><img src={c.logo} alt="" loading="lazy" /></li>
            )))}
          </ul>
        </div>
      )}
      {rest.length === 0 && <span className="flex-1" />}
      <a href={LEDGER_URL} target="_blank" rel="noreferrer" title="Starknet order ledger contract on Voyager" aria-label="Open the Starknet order ledger contract on Voyager" className="np-ledger-link">
        <img src={starknetLedger.logo} alt="" />
      </a>
    </div>
  );
}

function ProfileMenu({ acct, go, className = '' }: { acct: ReturnType<typeof useShadowAccount>; go: (s: Section) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const unlocked = !!acct.account;
  return (
    <div ref={ref} className={className}>
      <div className="relative">
      <button aria-label="Account" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="relative grid size-12 place-items-center rounded-full border border-white/[.12] bg-black/35 text-[#d9d3ec] backdrop-blur-xl transition hover:border-white/25 hover:text-white">
        <UserRound size={22} />
        <span className={`absolute right-1 top-1 size-2.5 rounded-full ring-2 ring-[#0b140f] ${unlocked ? 'bg-[#a3f0a3]' : 'bg-[#6f6a80]'}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-14 z-50 w-[220px] rounded-xl border border-white/[.1] bg-[#0d1710]/95 p-3.5 text-[11px] text-[#9d96b2] shadow-2xl backdrop-blur-xl">
          {acct.account ? (
            <>
              <p className="font-semibold text-white">Account created</p>
              <p className="mt-1 flex items-center gap-2 text-[#a3f0a3]"><span className="size-1.5 rounded-full bg-[#a3f0a3]" />Unlocked</p>
              <p className="mt-1 font-mono text-[10px] text-[#8b8499]">{shortHex(acct.account.accountId, 8, 6)}</p>
              <button className="mt-2.5 inline-flex items-center gap-1.5 text-[#b5aecb] hover:text-white" onClick={() => { acct.lock(); setOpen(false); }}><Lock size={12} />Lock</button>
            </>
          ) : acct.phase === 'none' ? (
            <>
              <p className="font-semibold text-white">Not created yet</p>
              <button className="mt-1.5 text-left text-[#b5aecb] hover:text-white" onClick={() => { go('account'); setOpen(false); }}>Create account</button>
            </>
          ) : (
            <>
              <p className="font-semibold text-white">Account created</p>
              <p className="mt-1 text-[#9d96b2]">Locked</p>
              <button className="mt-1.5 text-left text-[#b5aecb] hover:text-white" onClick={() => { go('account'); setOpen(false); }}>Unlock</button>
            </>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

export default function AppShell({ link }: { link: WalletLink }) {
  const [section, setSection] = useState<Section>(initialSection);
  const [chain, setChain] = useState(activeEvmChains[0]!);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [menu, setMenu] = useState(false);
  const [activating, setActivating] = useState<EvmChainInfo | null>(null);
  const activation = useActivation(activeEvmChains);
  const acct = useShadowAccount();
  const stark = useStarknetWallet();
  const view = useVaultView(chain, acct.account?.accountId ?? null, link.address);
  const markets = useMarkets(chain, acct.account?.accountId ?? null);

  const go = (s: Section) => { setSection(s); setMenu(false); window.history.replaceState(null, '', `#${s}`); window.scrollTo({ top: 0 }); };
  const ctx: AppCtx = useMemo(() => ({ chain, setChain, acct, account: acct.account, view, markets, activation, activate: setActivating, link, stark, go, open: setDialog }), // eslint-disable-line react-hooks/exhaustive-deps
    [chain, acct, view, markets, activation, link, stark]);

  const body = {
    overview: <Overview ctx={ctx} />, swap: <SwapSection ctx={ctx} />, liquidity: <LiquiditySection ctx={ctx} />, markets: <MarketsSection ctx={ctx} />,
    orders: <OrdersSection ctx={ctx} />, feed: <FeedSection ctx={ctx} />, chains: <ChainsSection ctx={ctx} />, account: <AccountSection ctx={ctx} />,
  }[section];

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map((n) => (
        <button key={n.id} onClick={() => go(n.id)} aria-current={section === n.id ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-semibold transition ${section === n.id ? 'bg-white/[.09] text-white' : 'text-[#9d96b2] hover:bg-white/[.045] hover:text-white'}`}>{n.icon}{n.label}</button>
      ))}
    </nav>
  );

  return (
    <ActivationContext.Provider value={activation}>
    <div className="np-shell text-[#f3efff]">
      <div aria-hidden="true" className="np-grid pointer-events-none fixed inset-0" />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-white/[.07] bg-black/25 p-5 backdrop-blur-xl lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-3"><img src="/nullpools-logo.png" alt="" width={34} height={34} className="size-[34px] rounded-full" /><span className="np-display text-lg font-semibold tracking-[-.04em]">Nullpools</span></Link>
        {nav}
      </aside>

      <ChainTicker activation={activation} className="fixed left-[272px] right-[96px] top-[17px] z-30 hidden lg:flex" />
      <ProfileMenu acct={acct} go={go} className="fixed right-8 top-[13px] z-40 hidden lg:block" />

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[.07] bg-black/30 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex items-center gap-2.5"><img src="/nullpools-logo.png" alt="" width={28} height={28} className="size-7 rounded-full" /><span className="np-display hidden font-semibold sm:inline">Nullpools</span></Link>
        <ChainTicker activation={activation} className="mx-2 flex-1" />
        <div className="flex items-center gap-2"><ProfileMenu acct={acct} go={go} />
        <button aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="grid size-10 place-items-center rounded-xl border border-white/[.1]">{menu ? <X size={18} /> : <Menu size={18} />}</button></div>
      </header>
      {menu && <div className="fixed inset-x-0 top-[73px] z-20 border-b border-white/[.08] bg-[#0b140f]/95 p-4 backdrop-blur-xl lg:hidden">{nav}</div>}

      <main className="relative mx-auto w-full max-w-[1080px] px-4 py-8 sm:px-8 lg:ml-[240px] lg:w-[calc(100%-240px)] lg:max-w-none lg:px-12 lg:py-12">
        <div className="mx-auto max-w-[1000px]">
          {['swap', 'liquidity', 'markets', 'orders', 'feed'].includes(section) && activation.of(chain) === 'inactive' && (
            <div className={`mb-5 flex flex-wrap items-center gap-3 ${noticeWarn}`}>
              <span className="flex-1">The pool is not deployed on {chain.name} yet. Deploy it from your wallet (you pay the one-time gas), or pick a chain where it is deployed.</span>
              <button className="rounded-lg border border-white/[.14] px-3 py-1.5 font-semibold text-white hover:bg-white/[.08]" onClick={() => setActivating(chain)}>Deploy on {chain.name}</button>
            </div>
          )}
          {body}
        </div>
      </main>

      <AnimatePresence>
        {dialog === 'deposit' && <DepositDialog key="d" ctx={ctx} onClose={() => setDialog(null)} />}
        {dialog === 'withdraw' && <WithdrawDialog key="w" ctx={ctx} onClose={() => setDialog(null)} />}
        {dialog === 'transfer-deposit' && <TransferDepositDialog key="td" ctx={ctx} onClose={() => setDialog(null)} />}
        {dialog === 'route-deposit' && <PrivateRouteDialog key="rd" ctx={ctx} kind="deposit" onClose={() => setDialog(null)} />}
        {dialog === 'route-withdraw' && <PrivateRouteDialog key="rw" ctx={ctx} kind="withdraw" onClose={() => setDialog(null)} />}
        {dialog === 'create-market' && <CreateMarketDialog key="c" ctx={ctx} onClose={() => setDialog(null)} />}
        {activating && <ActivateChainDialog key="a" ctx={ctx} chain={activating} onClose={() => setActivating(null)} />}
      </AnimatePresence>
    </div>
    </ActivationContext.Provider>
  );
}
