import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatUnits, getAddress, isAddress } from 'viem';
import { activeEvmChains, type EvmChainInfo } from '../../lib/evmChains';
import { searchTokens, type TokenHit } from '../../lib/market/dexscreener';
import { useTokenInfo } from '../../lib/market/useTokenInfo';
import { formatAmount } from '../../lib/vault/format';
import { knownTokenLogoKey } from '../../lib/vault/knownTokens';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { readTokenMeta, type TokenMeta } from '../../lib/vault/chain';
import { publicClientFor } from './data';
import { useActivationView } from './activation';
import { WalkingCat } from './WalkingCat';
import type { AppCtx } from './ctx';

export const codeClass = 'font-mono text-[11px] tracking-[.02em]';
export const inputClass = 'w-full rounded-xl border border-white/[.11] bg-[#100d20]/70 px-3.5 py-3 text-sm text-[#f3efff] outline-none transition placeholder:text-[#746d89] focus:border-[#a78bfa]/70';
export const fieldLabel = 'mb-2 block text-[11px] font-semibold tracking-wide text-[#b5aecb]';
export const subCard = 'rounded-2xl border border-white/[.09] bg-white/[.025]';
export const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#a78bfa] px-4 py-3 text-sm font-bold text-[#181129] transition hover:bg-[#b9a4ff] disabled:cursor-not-allowed disabled:opacity-50';
export const secondaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/[.12] bg-white/[.035] px-4 py-3 text-sm font-semibold text-[#e8e1ff] transition hover:bg-white/[.08] disabled:cursor-not-allowed disabled:opacity-50';
export const noticeInfo = 'np-notice np-notice-info';
export const noticeWarn = 'np-notice np-notice-warn';
export const noticeError = 'np-notice np-notice-error';
export const noticeOk = 'np-notice np-notice-ok';
export const warnBox = noticeWarn;

/** The ledger balance under an amount box, with quick-fill buttons. `onPick` gets the exact amount as a plain decimal string. */
export function BalanceLine({ have, decimals, symbol, onPick, disabled }: { have: bigint; decimals: number; symbol: string; onPick?: (amount: string) => void; disabled?: boolean }) {
  const pick = (pct: number) => onPick?.(formatUnits(pct === 100 ? have : (have * BigInt(pct)) / 100n, decimals));
  return (
    <div className="mt-2 flex items-center justify-between gap-3">
      <p className="min-w-0 truncate text-[10px] text-[#8b8499]">In ledger: {formatAmount(have, decimals)} {symbol}</p>
      {onPick && (
        <div className="flex shrink-0 gap-1.5">
          {[25, 50, 100].map((pct) => (
            <button key={pct} type="button" disabled={disabled || have === 0n} onClick={() => pick(pct)}
              className="rounded-lg border border-white/[.16] px-2 py-0.5 text-[10px] font-bold text-[#cfc8e4] transition hover:border-white/[.32] hover:bg-white/[.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff812c]/60 disabled:cursor-not-allowed disabled:opacity-40">
              {pct === 100 ? 'MAX' : `${pct}%`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Logos ---------- */

const TOKEN_LOGOS: Record<string, string> = {
  ETH: '/tokens/eth.svg', WETH: '/tokens/eth.svg', BNB: '/tokens/bnb.svg', POL: '/tokens/pol.svg', MATIC: '/tokens/pol.svg',
  USDC: '/tokens/usdc.svg', USDT: '/tokens/usdt.svg', DAI: '/tokens/dai.svg', STRK: '/tokens/strk.svg', WBTC: '/tokens/wbtc.svg',
  CBBTC: '/tokens/cbbtc.svg', LINK: '/tokens/link.svg', UNI: '/tokens/uni.png', AAVE: '/tokens/aave.svg', USDE: '/tokens/usde.svg',
  ARB: '/tokens/arb.svg', OP: '/tokens/op.svg', PEPE: '/tokens/pepe.svg', USDG: '/tokens/usdg.png', PONS: '/tokens/pons.png',
  KBTC: '/tokens/kbtc.png', KNTQ: '/chains/elysium.png',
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
  const known = native ? undefined : knownTokenLogoKey(chain?.chainId, address);
  // A token whose exact contract we know uses the bundled issuer logo; any other token uses the logo DexScreener has for its contract.
  const src = native ? tokenLogoFor(symbol, chain) : (known ? TOKEN_LOGOS[known] : undefined) ?? info?.imageUrl ?? undefined;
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
  return <div className={`mb-5 ${noticeWarn}`}><b>Preview, not live.</b> {children}</div>;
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

/* ---------- Token picker: search, paste a contract address, pick ---------- */

export interface TokenOption { address: string; symbol: string; name?: string }

type Probe = { state: 'idle' } | { state: 'loading' } | { state: 'ok'; meta: TokenMeta } | { state: 'bad' };

const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * Opens a panel with a search field. Typing filters the list; pasting a contract address looks the token up on the chain and
 * offers it as a row to import and pick in one click. `onImport` saves the token to the user's list (the vault view's addToken).
 */
/** `pill` is the compact picker inside an amount box. `field` is the full-width picker that stands alone, styled like the chain picker. */
export function TokenPicker({ value, onChange, options, chain, label, onImport, variant = 'pill' }: { value: string; onChange: (address: string) => void; options: readonly TokenOption[]; chain: EvmChainInfo; label?: string; onImport?: (address: string) => Promise<void>; variant?: 'pill' | 'field' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [probe, setProbe] = useState<Probe>({ state: 'idle' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [found, setFound] = useState<{ hits: TokenHit[] | null; q: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // The list opens toward the left by default (the picker usually sits at the right end of an input). When the picker sits at the
  // left of its dialog that would run out of the dialog and get cut off, so it opens toward the right instead.
  const [openRight, setOpenRight] = useState(false);
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const host = box.current.closest('[role="dialog"]')?.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 48);
    const fitsLeftward = r.right - width >= (host?.left ?? 0) + 8;
    const fitsRightward = r.left + width <= (host?.right ?? window.innerWidth) - 8;
    setOpenRight(!fitsLeftward && fitsRightward);
  }, [open]);
  const close = () => { setOpen(false); setQ(''); setErr(null); setProbe({ state: 'idle' }); };
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const current = options.find((o) => o.address.toLowerCase() === value.toLowerCase()) ?? options[0];
  const needle = q.trim();
  const pasted = isAddress(needle, { strict: false }) ? getAddress(needle.toLowerCase()) : null;
  const known = pasted ? options.some((o) => o.address.toLowerCase() === pasted.toLowerCase()) : false;
  const importable = pasted && !known && onImport ? pasted : null;
  const shown = useMemo(() => {
    const n = needle.toLowerCase();
    if (!n) return options;
    return options.filter((o) => o.symbol.toLowerCase().includes(n) || (o.name ?? '').toLowerCase().includes(n) || o.address.toLowerCase().includes(n));
  }, [options, needle]);

  // Name or symbol search: only when an add-token handler exists, the text is not an address, and it is at least 2 characters.
  const searching = Boolean(onImport) && !pasted && needle.length >= 2;
  useEffect(() => {
    if (!searching) { setFound(null); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => { void searchTokens(chain.id, needle, ctl.signal).then((hits) => { if (!ctl.signal.aborted) setFound({ hits, q: needle }); }); }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [searching, needle, chain.id]);
  const hits = (found && found.q === needle && found.hits ? found.hits : []).filter((h) => !options.some((o) => o.address.toLowerCase() === h.address.toLowerCase()));

  useEffect(() => {
    setErr(null);
    if (!importable) { setProbe({ state: 'idle' }); return; }
    const pub = publicClientFor(chain);
    if (!pub) { setProbe({ state: 'bad' }); return; }
    let live = true;
    setProbe({ state: 'loading' });
    readTokenMeta(pub, importable, chain.nativeSymbol).then((meta) => { if (live) setProbe({ state: 'ok', meta }); }).catch(() => { if (live) setProbe({ state: 'bad' }); });
    return () => { live = false; };
  }, [importable, chain]);

  const pick = (address: string) => { onChange(address); close(); };
  const importAndPick = async () => {
    if (!importable || !onImport) return;
    setBusy(true); setErr(null);
    try { await onImport(importable); pick(importable); } catch (e) { setErr(e instanceof Error ? e.message.split('\n')[0] ?? 'Could not add this token.' : 'Could not add this token.'); } finally { setBusy(false); }
  };

  return (
    <div ref={box} className="relative">
      {label && <span className={fieldLabel}>{label}</span>}
      <button type="button" aria-haspopup="listbox" aria-expanded={open} disabled={options.length === 0} onClick={() => (open ? close() : setOpen(true))} className={variant === 'field' ? `${inputClass} flex items-center gap-3 text-left font-semibold hover:border-white/[.28] disabled:opacity-50` : 'flex w-full items-center gap-2 rounded-xl border border-white/[.16] bg-[#29233f] px-3 py-2 text-xs font-bold text-[#eee9ff] transition hover:border-white/[.32] hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff812c]/60 disabled:opacity-50'}>
        {current ? <><TokenLogo symbol={current.symbol} chain={chain} address={current.address} size={variant === 'field' ? 22 : 20} /><span className="flex-1 truncate text-left">{current.symbol}</span></> : <span className="flex-1 text-left">No token</span>}<ChevronDown size={variant === 'field' ? 15 : 13} className={`shrink-0 text-[#b5aecb] transition ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .12 }} className={`absolute ${openRight ? 'left-0' : 'right-0'} z-40 mt-2 w-[300px] max-w-[calc(100vw-3rem)] overflow-hidden rounded-xl border border-white/[.12] bg-[#19152d] shadow-2xl`}>
            <div className="border-b border-white/[.08] p-2">
              <div className="flex items-center gap-2 rounded-lg border border-white/[.1] bg-[#100d20]/70 px-2.5 focus-within:border-[#a78bfa]/70">
                <Search size={14} className="shrink-0 text-[#8b8499]" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false} autoComplete="off" aria-label="Search tokens or paste a contract address" placeholder={onImport ? 'Search or paste token address' : 'Search tokens'} className="w-full bg-transparent py-2.5 text-[12px] text-[#f3efff] outline-none placeholder:text-[#746d89]" />
              </div>
            </div>
            <ul role="listbox" className="max-h-[260px] overflow-y-auto p-1.5">
              {importable && (
                <li>
                  {probe.state === 'loading' && <p className="flex items-center gap-2 px-2.5 py-3 text-[11px] text-[#9690a8]"><Spinner />Looking up this token on {chain.name}…</p>}
                  {probe.state === 'bad' && <p className="px-2.5 py-3 text-[11px] leading-5 text-[#ff9b86]">This address is not an ERC-20 token on {chain.name}.</p>}
                  {probe.state === 'ok' && (
                    <button type="button" role="option" aria-selected={false} disabled={busy} onClick={() => void importAndPick()} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-[#e9e4f5] hover:bg-white/[.07] disabled:opacity-60">
                      <TokenLogo symbol={probe.meta.symbol} chain={chain} address={probe.meta.address} size={22} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{probe.meta.symbol}</span><span className="block text-[10px] text-[#8b8499]">{shortAddress(probe.meta.address)}</span></span>
                      <span className="shrink-0 rounded-md bg-[#a78bfa] px-2 py-1 text-[10px] font-bold text-[#181129]">{busy ? 'Adding…' : 'Add and pick'}</span>
                    </button>
                  )}
                  {err && <p className="px-2.5 pb-2 text-[11px] text-[#ff9b86]">{err}</p>}
                </li>
              )}
              {shown.map((o) => {
                const selected = current?.address.toLowerCase() === o.address.toLowerCase();
                const native = o.address.toLowerCase() === NATIVE_TOKEN;
                return (
                  <li key={o.address}>
                    <button type="button" role="option" aria-selected={selected} onClick={() => pick(o.address)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-[#e9e4f5] hover:bg-white/[.07]">
                      <TokenLogo symbol={o.symbol} chain={chain} address={o.address} size={22} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.symbol}</span>{!native && <span className="block text-[10px] text-[#8b8499]">{o.name ? `${o.name} · ` : ''}{shortAddress(o.address)}</span>}</span>
                      {selected && <Check size={13} className="shrink-0 text-[#a3f0a3]" />}
                    </button>
                  </li>
                );
              })}
              {hits.length > 0 && (
                <li aria-hidden className="px-2.5 pb-1 pt-2 text-[10px] font-semibold text-[#8b8499]">Found on DexScreener. Check the address before you add one.</li>
              )}
              {hits.map((h) => (
                <li key={`hit-${h.address}`}>
                  <button type="button" role="option" aria-selected={false} onClick={() => setQ(h.address)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-[#e9e4f5] hover:bg-white/[.07]">
                    <TokenLogo symbol={h.symbol} chain={chain} address={h.address} size={22} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{h.symbol}</span><span className="block truncate text-[10px] text-[#8b8499]">{h.name ? `${h.name} · ` : ''}{shortAddress(h.address)}</span></span>
                    <span className="shrink-0 text-[10px] text-[#8b8499]">{h.liquidityUsd >= 1000 ? `$${Math.round(h.liquidityUsd / 1000)}k` : `$${Math.round(h.liquidityUsd)}`}</span>
                  </button>
                </li>
              ))}
              {shown.length === 0 && hits.length === 0 && !importable && <li className="px-2.5 py-3 text-[11px] leading-5 text-[#7d768f]">{onImport ? 'No token matches. Paste its contract address to add it.' : 'No token matches.'}</li>}
            </ul>
          </motion.div>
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
