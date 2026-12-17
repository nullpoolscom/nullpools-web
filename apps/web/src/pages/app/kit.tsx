import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { activeEvmChains, type EvmChainInfo } from '../../lib/evmChains';
import { useTokenInfo } from '../../lib/market/useTokenInfo';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { useActivationView } from './activation';
import { WalkingCat } from './WalkingCat';
import type { AppCtx } from './ctx';

export const codeClass = 'font-mono text-[11px] tracking-[.02em]';
export const inputClass = 'w-full rounded-xl border border-white/[.11] bg-[#100d20]/70 px-3.5 py-3 text-sm text-[#f3efff] outline-none transition placeholder:text-[#746d89] focus:border-[#a78bfa]/70';
export const fieldLabel = 'mb-2 block text-[11px] font-semibold tracking-wide text-[#b5aecb]';
export const subCard = 'rounded-2xl border border-white/[.09] bg-white/[.025]';
export const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#a78bfa] px-4 py-3 text-sm font-bold text-[#181129] transition hover:bg-[#b9a4ff] disabled:cursor-not-allowed disabled:opacity-50';
export const secondaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/[.12] bg-white/[.035] px-4 py-3 text-sm font-semibold text-[#e8e1ff] transition hover:bg-white/[.08] disabled:cursor-not-allowed disabled:opacity-50';
export const warnBox = 'rounded-xl border border-[#ff8d70]/20 bg-[#ff8d70]/[.045] p-3 text-[10px] leading-[1.7] text-[#c3aaa5]';

/* ---------- Logos ---------- */

const TOKEN_LOGOS: Record<string, string> = {
  ETH: '/tokens/eth.svg', WETH: '/tokens/eth.svg', BNB: '/tokens/bnb.svg', POL: '/tokens/pol.svg', MATIC: '/tokens/pol.svg',
  USDC: '/tokens/usdc.svg', USDT: '/tokens/usdt.svg', DAI: '/tokens/dai.svg', STRK: '/tokens/strk.svg', WBTC: '/tokens/wbtc.svg',
  CBBTC: '/tokens/cbbtc.svg', LINK: '/tokens/link.svg', UNI: '/tokens/uni.svg', AAVE: '/tokens/aave.svg', USDE: '/tokens/usde.svg',
  ARB: '/tokens/arb.svg', OP: '/tokens/op.svg', PEPE: '/tokens/pepe.svg', USDG: '/tokens/usdg.png', PONS: '/tokens/pons.png',
};

/** Official logo for a token symbol when we have one. HYPE has no token logo, so it uses its chain's mark. */
export function tokenLogoFor(symbol: string, chain?: EvmChainInfo): string | undefined {
  const key = symbol.toUpperCase();
  if (key === 'HYPE') return activeEvmChains.find((c) => c.id === 'hyperevm')?.logo;
  if (key === 'ETH' && chain?.id === 'base') return TOKEN_LOGOS.ETH;
  return TOKEN_LOGOS[key];
}

/**
 * A token's logo. With an address, the logo comes from DexScreener for that exact contract (a token that only shares a
 * symbol with a famous one never borrows its logo); the native coin uses its bundled logo. Without a logo it shows two letters.
 */
export function TokenLogo({ symbol, chain, address, size = 28 }: { symbol: string; chain?: EvmChainInfo; address?: string; size?: number }) {
  const native = !address || address.toLowerCase() === NATIVE_TOKEN;
  const info = useTokenInfo(chain?.id, native ? null : address);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [info?.imageUrl]);
  const src = native ? tokenLogoFor(symbol, chain) : info?.imageUrl ?? undefined;
  const style = { width: size, height: size };
  if (src && !broken) return <img src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="shrink-0 rounded-full np-logo-ring" style={style} />;
  return <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full border border-white/15 bg-white/[.06] font-bold text-[#d8e3d3]" style={{ ...style, fontSize: Math.max(9, size * 0.36) }}>{symbol.slice(0, 2).toUpperCase()}</span>;
}

export function ChainLogo({ chain, size = 22 }: { chain: Pick<EvmChainInfo, 'logo' | 'name'>; size?: number }) {
  return <img src={chain.logo} alt="" width={size} height={size} className="shrink-0 rounded-full" style={{ width: size, height: size }} />;
}

/* ---------- Small blocks ---------- */

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex items-start justify-between gap-4 text-[10px]"><span className="shrink-0 text-[#8b8499]">{label}</span><span className="min-w-0 break-words text-right font-semibold text-[#e9e4f5]">{value}</span></div>;
}

export function StatPanel({ label, value, note, icon }: { label: string; value: string; note: string; icon: ReactNode }) {
  return <div className={`${subCard} p-4`}><div className="flex items-center justify-between text-[#8f889f]"><span className="text-[10px] font-semibold">{label}</span>{icon}</div><p className="np-display mt-3 text-[22px] font-semibold tracking-[-.04em]">{value}</p><p className="mt-1 text-[9px] text-[#7d768f]">{note}</p></div>;
}

export function QuickButton({ onClick, icon, label, hot = false }: { onClick: () => void; icon: ReactNode; label: string; hot?: boolean }) {
  return <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-semibold transition ${hot ? 'bg-[#a78bfa] text-[#181129] hover:bg-[#b9a4ff]' : 'border border-white/[.12] bg-white/[.04] text-[#e8e1ff] hover:bg-white/[.08]'}`}>{icon}{label}</button>;
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`np-spin ${className}`} aria-hidden="true" />;
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="np-display text-[30px] font-semibold tracking-[-.055em] sm:text-[36px]">{title}</h1>{subtitle && <p className="mt-2 max-w-3xl text-sm text-[#9d96b2]">{subtitle}</p>}</div>
      {action}
    </div>
  );
}

/** A section that is designed but not live. Sample content must never read as real data. */
export function PreviewBanner({ children }: { children: ReactNode }) {
  return <div className="mb-5 rounded-xl border border-[#ff8d70]/25 bg-[#ff8d70]/[.06] px-4 py-3 text-[11px] leading-[1.6] text-[#d9bdb4]"><b className="font-semibold text-[#ffb49b]">Preview, not live.</b> {children}</div>;
}

/* ---------- Chain picker with real logos ---------- */

export function ChainPicker({ value, onChange, label = 'Chain', chains = activeEvmChains }: { value: EvmChainInfo; onChange: (c: EvmChainInfo) => void; label?: string; chains?: readonly EvmChainInfo[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const act = useActivationView();
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = chains.filter((c) => !needle || c.name.toLowerCase().includes(needle) || String(c.chainId) === needle);
    return act ? [...rows].sort((a, b) => Number(act.of(b) === 'active') - Number(act.of(a) === 'active')) : rows;
  }, [chains, q, act]);
  return (
    <div ref={box} className="relative">
      {label && <span className={fieldLabel}>{label}</span>}
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${inputClass} flex items-center gap-3 text-left`}>
        <ChainLogo chain={value} size={22} /><span className="flex-1">{value.name}</span><ChevronDown size={15} className={`text-[#8b8499] transition ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul role="listbox" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .14 }} className="absolute z-40 mt-2 max-h-[320px] w-full overflow-y-auto rounded-xl border border-white/[.12] bg-[#19152d] p-1.5 shadow-2xl">
            {chains.length > 8 && <li className="sticky top-0 bg-[#0d1710] p-1.5"><input autoFocus className={inputClass + ' !py-2 text-[12px]'} placeholder="Search chains" value={q} onChange={(e) => setQ(e.target.value)} /></li>}
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" role="option" aria-selected={c.id === value.id} onClick={() => { onChange(c); setOpen(false); setQ(''); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] text-[#e9e4f5] transition hover:bg-white/[.07]">
                  <ChainLogo chain={c} size={22} /><span className="flex-1">{c.name}</span>{act && act.of(c) === 'inactive' && <span className="text-[10px] text-[#7d768f]">Not deployed</span>}{c.id === value.id && <Check size={14} className="text-[#a3f0a3]" />}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-3 py-2 text-[11px] text-[#7d768f]">No chain matches.</li>}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Token picker with logos ---------- */

export interface TokenOption { address: string; symbol: string; name?: string }

export function TokenPicker({ value, onChange, options, chain, label }: { value: string; onChange: (address: string) => void; options: readonly TokenOption[]; chain: EvmChainInfo; label?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const current = options.find((o) => o.address.toLowerCase() === value.toLowerCase()) ?? options[0];
  return (
    <div ref={box} className="relative">
      {label && <span className={fieldLabel}>{label}</span>}
      <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={options.length === 0} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 rounded-xl bg-[#29233f] px-3 py-2 text-xs font-bold text-[#eee9ff] disabled:opacity-50">
        {current ? <><TokenLogo symbol={current.symbol} chain={chain} address={current.address} size={20} /><span className="flex-1 text-left">{current.symbol}</span></> : <span className="flex-1 text-left">No token</span>}<ChevronDown size={13} className="text-[#8b8499]" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul role="listbox" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .12 }} className="absolute right-0 z-40 mt-2 max-h-[260px] min-w-[190px] overflow-y-auto rounded-xl border border-white/[.12] bg-[#19152d] p-1.5 shadow-2xl">
            {options.map((o) => (
              <li key={o.address}><button type="button" role="option" aria-selected={o === current} onClick={() => { onChange(o.address); setOpen(false); }} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-[#e9e4f5] hover:bg-white/[.07]"><TokenLogo symbol={o.symbol} chain={chain} size={20} /><span className="flex-1 font-semibold">{o.symbol}</span>{o === current && <Check size={13} className="text-[#a3f0a3]" />}</button></li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Modal ---------- */

export function Modal({ title, subtitle, onClose, children, wide = false, locked = false }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean; locked?: boolean }) {
  const reduced = useReducedMotion() ?? false;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !locked) onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose, locked]);
  return (
    <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#070610]/75 p-0 backdrop-blur-md sm:items-center sm:p-5" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}>
      <motion.section role="dialog" aria-modal="true" aria-labelledby="np-dialog-title" initial={reduced ? false : { opacity: 0, y: 18, scale: .985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduced ? undefined : { opacity: 0, y: 12 }} transition={{ duration: reduced ? 0 : .22 }} className={`max-h-[92dvh] w-full ${wide ? 'max-w-[640px]' : 'max-w-[540px]'} overflow-y-auto rounded-t-[26px] border border-white/[.1] bg-[#19152d] p-5 shadow-2xl sm:rounded-[26px] sm:p-7`}>
        <div className="flex items-start justify-between gap-4">
          <div><h2 id="np-dialog-title" className="np-display text-[23px] font-semibold tracking-[-.04em]">{title}</h2>{subtitle && <p className="mt-1 text-[11px] leading-5 text-[#9690a8]">{subtitle}</p>}</div>
          <button onClick={onClose} disabled={locked} className="grid size-9 shrink-0 place-items-center rounded-xl text-[#9d96b2] transition hover:bg-white/[.06] disabled:opacity-40" aria-label="Close"><X size={17} /></button>
        </div>
        <div className="mt-6">{children}</div>
      </motion.section>
    </motion.div>
  );
}

/* ---------- Action state ---------- */

export interface ActionDone { message: string; hash?: string }

/** Progress strip for a running action: a walking cat, the current step, and a sliding bar. */
export function Progress({ step }: { step: string | null }) {
  return (
    <div role="status" className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-white/[.09] bg-white/[.03] py-1 pl-2 pr-4 text-[12px]">
      <WalkingCat size={76} className="shrink-0" /><span>{step ?? 'Working'}…</span><i className="np-bar" aria-hidden="true" />
    </div>
  );
}

export function SuccessMark() {
  return <svg className="np-check shrink-0" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="9" opacity=".5" /><path d="M5.5 10.5l3 3 6-6.5" /></svg>;
}

/** Shown wherever the vault is missing on the chosen chain. Anyone can deploy it from their own wallet. */
export function NotDeployed({ ctx, onClose, center = false }: { ctx: AppCtx; onClose?: () => void; center?: boolean }) {
  return (
    <div className={`${warnBox} flex flex-col gap-3 ${center ? 'items-center p-6 text-center text-[12px]' : 'items-start'}`}>
      <p>The vault is not deployed on {ctx.chain.name} yet.{ctx.chain.vault ? ' You can switch it on yourself: one transaction from your wallet, at the same vault address as on every other chain.' : ''}</p>
      {ctx.chain.vault && <button className={secondaryBtn} onClick={() => { onClose?.(); ctx.activate(ctx.chain); }}>Deploy {ctx.chain.name} myself</button>}
    </div>
  );
}
