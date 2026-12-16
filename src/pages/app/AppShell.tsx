import { AnimatePresence } from 'framer-motion';
import { Activity, ArrowLeftRight, Droplets, KeyRound, LayoutDashboard, Lock, Menu, Network, Store, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { activeEvmChains } from '../../lib/evmChains';
import { useStarknetWallet } from '../../lib/starknet/ledgerWallet';
import { shortHex } from '../../lib/vault/format';
import AccountSection from './AccountSection';
import './app.css';
import CreateMarketDialog from './CreateMarketDialog';
import type { AppCtx, DialogKind, Section } from './ctx';
import { useVaultView, type WalletLink } from './data';
import { DepositDialog, WithdrawDialog } from './Dialogs';
import NetworkSection from './NetworkSection';
import OrdersSection from './OrdersSection';
import Overview from './Overview';
import { LiquiditySection, MarketsSection } from './Preview';
import SwapSection from './SwapSection';
import { useShadowAccount } from './useShadowAccount';

const NAV: { id: Section; label: string; icon: ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={17} /> },
  { id: 'swap', label: 'Swap', icon: <ArrowLeftRight size={17} /> },
  { id: 'liquidity', label: 'Liquidity', icon: <Droplets size={17} /> },
  { id: 'markets', label: 'Shadow markets', icon: <Store size={17} /> },
  { id: 'orders', label: 'Orders', icon: <Activity size={17} /> },
  { id: 'network', label: 'Network', icon: <Network size={17} /> },
  { id: 'account', label: 'Account', icon: <KeyRound size={17} /> },
];

function initialSection(): Section {
  const h = window.location.hash.replace('#', '') as Section;
  return NAV.some((n) => n.id === h) ? h : 'overview';
}

export default function AppShell({ link }: { link: WalletLink }) {
  const [section, setSection] = useState<Section>(initialSection);
  const [chain, setChain] = useState(activeEvmChains[0]!);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [menu, setMenu] = useState(false);
  const acct = useShadowAccount();
  const stark = useStarknetWallet();
  const view = useVaultView(chain, acct.account?.accountId ?? null, link.address);

  const go = (s: Section) => { setSection(s); setMenu(false); window.history.replaceState(null, '', `#${s}`); window.scrollTo({ top: 0 }); };
  const ctx: AppCtx = useMemo(() => ({ chain, setChain, acct, account: acct.account, view, link, stark, go, open: setDialog }), // eslint-disable-line react-hooks/exhaustive-deps
    [chain, acct, view, link, stark]);

  const body = {
    overview: <Overview ctx={ctx} />, swap: <SwapSection ctx={ctx} />, liquidity: <LiquiditySection ctx={ctx} />, markets: <MarketsSection ctx={ctx} />,
    orders: <OrdersSection ctx={ctx} />, network: <NetworkSection />, account: <AccountSection ctx={ctx} />,
  }[section];

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map((n) => (
        <button key={n.id} onClick={() => go(n.id)} aria-current={section === n.id ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-semibold transition ${section === n.id ? 'bg-white/[.09] text-white' : 'text-[#9d96b2] hover:bg-white/[.045] hover:text-white'}`}>{n.icon}{n.label}</button>
      ))}
    </nav>
  );

  return (
    <div className="np-shell text-[#f3efff]">
      <div aria-hidden="true" className="np-grid pointer-events-none fixed inset-0" />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-white/[.07] bg-black/25 p-5 backdrop-blur-xl lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-3"><img src="/nullpools-logo.png" alt="" width={34} height={34} className="size-[34px] rounded-full" /><span className="np-display text-lg font-semibold tracking-[-.04em]">Nullpools</span></Link>
        {nav}
        <div className="mt-auto rounded-xl border border-white/[.08] bg-white/[.03] p-3 text-[11px] text-[#9d96b2]">
          {acct.account ? <><p className="flex items-center gap-2 font-semibold text-[#a3f0a3]"><span className="size-1.5 rounded-full bg-[#a3f0a3]" />Unlocked</p><p className="mt-1 font-mono text-[10px] text-[#8b8499]">{shortHex(acct.account.accountId, 8, 6)}</p><button className="mt-2 inline-flex items-center gap-1.5 text-[#b5aecb] hover:text-white" onClick={acct.lock}><Lock size={12} />Lock</button></> : <button className="text-left hover:text-white" onClick={() => go('account')}>{acct.phase === 'none' ? 'No account yet. Create one.' : 'Account locked. Unlock.'}</button>}
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[.07] bg-black/30 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex items-center gap-2.5"><img src="/nullpools-logo.png" alt="" width={28} height={28} className="size-7 rounded-full" /><span className="np-display font-semibold">Nullpools</span></Link>
        <button aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="grid size-10 place-items-center rounded-xl border border-white/[.1]">{menu ? <X size={18} /> : <Menu size={18} />}</button>
      </header>
      {menu && <div className="fixed inset-x-0 top-[57px] z-20 border-b border-white/[.08] bg-[#0b140f]/95 p-4 backdrop-blur-xl lg:hidden">{nav}</div>}

      <main className="relative mx-auto w-full max-w-[1080px] px-4 py-8 sm:px-8 lg:ml-[240px] lg:w-[calc(100%-240px)] lg:max-w-none lg:px-12 lg:py-12">
        <div className="mx-auto max-w-[1000px]">{body}</div>
      </main>

      <AnimatePresence>
        {dialog === 'deposit' && <DepositDialog key="d" ctx={ctx} onClose={() => setDialog(null)} />}
        {dialog === 'withdraw' && <WithdrawDialog key="w" ctx={ctx} onClose={() => setDialog(null)} />}
        {dialog === 'create-market' && <CreateMarketDialog key="c" ctx={ctx} onClose={() => setDialog(null)} />}
      </AnimatePresence>
    </div>
  );
}
