import { activeEvmChains } from '../lib/evmChains';
import { fetchStats, type LandingStats } from '../lib/vault/api';
import { useActivation } from './app/activation';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, CircleDashed, Copy, Layers, Link2, LoaderCircle, Route, Scan, Shuffle, ShieldCheck, Zap } from 'lucide-react';
import { useScrollEffects } from '@/hooks/use-scroll-effects';
import './landing.css';


const compactUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const wholeNumber = new Intl.NumberFormat('en-US');

interface StatItem { label: string; value: string; note: string; Icon: typeof Layers; href?: string }

function StatCard({ stat, index }: { stat: StatItem; index: number }) {
  const body = (
    <>
      <span className="stat-icon" aria-hidden="true"><stat.Icon strokeWidth={1.4} /></span>
      <span className="stat-value">{stat.value}</span>
      <span className="stat-label">{stat.label}</span>
      <span className="stat-note">{stat.note}</span>
    </>
  );
  return (
    <li className="pair-card stat-card" style={{ '--i': index } as CSSProperties}>
      {stat.href
        ? <a className="stat-link" href={stat.href} target="_blank" rel="noreferrer">{body}</a>
        : <div className="stat-link">{body}</div>}
    </li>
  );
}

export function Arrow() {
  return <svg className="arrow" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M3.5 12.5 12 4m0 0H5m7 0v7" stroke="currentColor" strokeWidth="1.3" /></svg>;
}

function StepIcon({ type }: { type: 'create' | 'swap' | 'shield' | 'unshield' }) {
  const paths = {
    create: <><path d="M12 4v16M4 12h16" /><circle cx="12" cy="12" r="9" /></>,
    swap: <><path d="M4 8h14l-3-3M20 16H6l3 3" /><path d="M18 8v-3M6 16v3" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" /><path d="M8.5 12h7" /></>,
    unshield: <><path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" /><path d="M12 15V9m0 0-2.5 2.5M12 9l2.5 2.5" /></>,
  };
  return <svg className="step-icon-svg" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">{paths[type]}</svg>;
}

function MarketGlyph() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.25" stroke="currentColor" strokeWidth="1.1" /><path d="M12 8v8m-3-4h6" stroke="currentColor" strokeWidth="1.1" /></svg>;
}

function ArchitectureGlyph({ type }: { type: 'pool' | 'hooks' | 'liquidity' | 'privacy' | 'settlement' }) {
  const drawings = {
    pool: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.8 7.5 4.4 7.5-4.4M12 12.2V21" /><circle cx="12" cy="8" r="1.5" /></>,
    hooks: <><path d="M5 5h14v14H5z" /><path d="M8 9.5 10.5 12 8 14.5M13 14h3" /><path d="M2.5 12H5m14 0h2.5" /></>,
    liquidity: <><circle cx="7" cy="8" r="3" /><circle cx="17" cy="8" r="3" /><circle cx="12" cy="17" r="3" /><path d="m9.5 10 1.2 4m3.8-4-1.2 4m-3.3-6h4" /></>,
    privacy: <><path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>,
    settlement: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.8 7.5 4.4 7.5-4.4M12 12.2V21" /><path d="m9.5 9.5 1.5 1.5 3.5-3.5" /></>,
  };
  return <svg className="arch-stage-illustration" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[type]}</svg>;
}


export function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li' | 'article' }) {
  return (
    <Tag className={`reveal ${className}`} data-reveal style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </Tag>
  );
}

export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <Reveal className="section-head">
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
    </Reveal>
  );
}

/* ---------- isometric wireframe icons ---------- */
type P2 = [number, number];
const proj = (x: number, y: number, z: number): P2 => [100 + (x + y) * 0.866, 104 + (y - x) * 0.5 - z];
const poly = (pts: P2[], close = true) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ') + (close ? 'Z' : '');

function extrude(shape: P2[], depth: number, closed = true, tangents = false) {
  const front = shape.map(([x, z]) => proj(x, 0, z));
  const back = shape.map(([x, z]) => proj(x, depth, z));
  let sides = '';
  if (tangents) {
    const xs = front.map((p) => p[0]);
    const lo = xs.indexOf(Math.min(...xs));
    const hi = xs.indexOf(Math.max(...xs));
    [lo, hi].forEach((i) => { sides += `M${front[i][0].toFixed(1)} ${front[i][1].toFixed(1)}L${back[i][0].toFixed(1)} ${back[i][1].toFixed(1)}`; });
  } else {
    front.forEach((f, i) => { sides += `M${f[0].toFixed(1)} ${f[1].toFixed(1)}L${back[i][0].toFixed(1)} ${back[i][1].toFixed(1)}`; });
  }
  return { front: poly(front, closed), back: poly(back, closed), sides };
}
const circle = (cx: number, cz: number, r: number, n = 40): P2[] => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cz + Math.sin((i / n) * Math.PI * 2) * r]);

function IsoShape({ kind }: { kind: 'window' | 'shield' | 'bolt' | 'coin' }) {
  const parts = useMemo(() => {
    const out: { d: string; faint?: boolean }[] = [];
    const add = (e: ReturnType<typeof extrude>) => { out.push({ d: e.front }, { d: e.back, faint: true }, { d: e.sides }); };
    if (kind === 'window') {
      add(extrude([[-52, -62], [52, -62], [52, 62], [-52, 62]], 16));
      out.push({ d: poly([[-36, 38], [36, 38], [36, 28], [-36, 28]].map(([x, z]) => proj(x, 0, z)) as P2[]) });
      out.push({ d: poly([[-36, 14], [36, 14], [36, -40], [-36, -40]].map(([x, z]) => proj(x, 0, z)) as P2[]) });
      out.push({ d: poly([[-28, 2], [28, 2], [28, -28], [-28, -28]].map(([x, z]) => proj(x, 0, z)) as P2[]), faint: true });
    } else if (kind === 'shield') {
      add(extrude([[0, 66], [48, 48], [48, 6], [0, -62], [-48, 6], [-48, 48]], 18));
      out.push({ d: poly([[-22, 4], [-6, -12], [24, 26]].map(([x, z]) => proj(x, 0, z)) as P2[], false) });
    } else if (kind === 'bolt') {
      add(extrude([[18, 70], [-34, 4], [-2, 4], [-18, -70], [36, 6], [4, 6]], 20));
    } else {
      add(extrude(circle(0, 0, 58), 20, true, true));
      out.push({ d: poly(circle(0, 0, 44).map(([x, z]) => proj(x, 0, z)) as P2[]), faint: true });
      out.push({ d: poly([[10, 34], [-14, 30], [-18, 12], [14, -8], [16, -28], [-10, -34], [-18, -26]].map(([x, z]) => proj(x, 0, z)) as P2[], false) });
      out.push({ d: poly([[0, 44], [0, -44]].map(([x, z]) => proj(x, 0, z)) as P2[], false) });
    }
    return out;
  }, [kind]);
  return (
    <svg className="iso" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      {parts.map((part, i) => <path key={i} d={part.d} className={part.faint ? 'iso-faint' : undefined} />)}
    </svg>
  );
}

const navItems = [
  { href: '/architecture', label: 'Architecture' },
  { href: '/protocol-flow', label: 'Protocol flow' },
  { href: '/become-relayer', label: 'Relayers' },
  { href: '/fees', label: 'Fees' },
  { href: '/docs/introduction', label: 'Docs' },
  { href: '#faq', label: 'FAQ' },
];

const navHref = (home: string, href: string) => (href.startsWith('/') ? href : `${home}${href}`);

const featureCards: { tone: string; title: string; text: string; iso: 'window' | 'shield' | 'bolt' | 'coin'; Icon: typeof Zap }[] = [
  { tone: 'emerald', iso: 'window', Icon: Layers, title: 'Permissionless shadow pools', text: 'Create a pool for any token pair on a supported EVM chain. No listing, no approval, creator-owned fee share.' },
  { tone: 'rose', iso: 'shield', Icon: ShieldCheck, title: 'Post-quantum authorization', text: 'Accounts are keyed by ML-DSA (FIPS 204) public keys. Every withdrawal, swap and liquidity action needs a valid ML-DSA signature.' },
  { tone: 'amber', iso: 'bolt', Icon: Zap, title: 'A vault with no owner', text: 'One shared pool per chain with no owner, no proxy, no pause and no admin. Only the account’s own signature moves funds.' },
  { tone: 'blue', iso: 'coin', Icon: Link2, title: 'Open relayer network', text: 'Anyone with gas can relay signed orders and earn a fee. You can always submit your own order if no relayer picks it up.' },
];

const steps = [
  { Icon: Copy, title: 'Create a pool', text: 'Pick a token pair on one chain and publish the pool, discoverable by pool or token address.' },
  { Icon: Scan, title: 'Deposit to the vault', text: 'Move any token into the shared pool. Your balance belongs to your ML-DSA account.' },
  { Icon: CircleDashed, title: 'Sign and swap', text: 'Sign the order in your browser. The vault executes the route you chose, with your minimum output.' },
  { Icon: ShieldCheck, title: 'A relayer settles', text: 'Any relayer submits it onchain for a small fee. Every action gets its own transaction hash.' },
];

const miniFeatures = [
  { Icon: Zap, title: 'Hooks per pool', text: 'Programmable behavior at the pool level.' },
  { Icon: Route, title: 'Cross-source routing', text: 'Nullpools pools, KyberSwap and 0x when supported.' },
  { Icon: Link2, title: 'One account, every chain', text: 'One ML-DSA seed gives the same account id on each chain.' },
  { Icon: ShieldCheck, title: 'No upgrade key', text: 'New versions are new vaults. You choose whether to move.' },
];

const routeRows = [
  { Icon: Layers, name: 'Nullpools pool', state: 'Best route', done: true },
  { Icon: Shuffle, name: 'KyberSwap quote', state: 'Compared', done: true },
  { Icon: Route, name: '0x quote', state: 'Quoting', done: false },
  { Icon: ShieldCheck, name: 'ML-DSA signature', state: 'Required', done: false, dim: true },
];

const bars = [
  [52, 38, 14, 8], [70, 58, 26, 10], [84, 66, 38, 12], [96, 78, 50, 14],
];

type FeeUnit = 'percent' | 'usd';
const feeRows: { name: string; pct: number; text: string; featured?: boolean; items: string[] }[] = [
  { name: 'Creator', pct: 0.5, text: 'Paid to the pool creator on every swap.', items: ['Share of the 1% swap fee', 'Set by the protocol, not the pool', 'Accrues per pool'] },
  { name: 'Liquidity providers', pct: 0.3, featured: true, text: 'Split between independent LPs in proportion to their positions.', items: ['Proportional to your position', 'Withdraw only what you own', 'Accounting settled onchain', 'Visible in the pool accounting'] },
  { name: 'Treasury', pct: 0.2, text: 'Funds protocol development and operations.', items: ['Share of the 1% swap fee', 'Taken from gross swap output', 'Visible in the pool accounting'] },
];

const principles = [
  { tag: 'No owner', text: 'The vault has no owner, no proxy, no pause and no admin function. Its rules are fixed when it is deployed.' },
  { tag: 'Post-quantum auth', text: 'Funds move only with a valid ML-DSA signature from the account that owns them.' },
  { tag: 'Honest privacy', text: 'Accounts are pseudonymous inside a shared pool. Privacy grows with the number of people using it.' },
  { tag: 'Open relaying', text: 'Anyone can relay an order. Relayers hold no custody and cannot change what you signed.' },
  { tag: 'Fees', text: 'The 1% swap fee splits 0.1 / 0.7 / 0.2. The relayer fee is network gas plus 20% and 0.2% of the amount, signed into your order.' },
  { tag: 'Fail-closed', text: 'A chain counts as live only where the pool’s code exists at its fixed address. The app checks that on-chain.' },
];

const stats = [
  { value: 1, decimals: 0, suffix: '%', label: 'Total swap fee' },
  { value: 0.5, decimals: 1, suffix: '%', label: 'To the creator' },
  { value: 0.3, decimals: 1, suffix: '%', label: 'To the LPs' },
  { value: 0.2, decimals: 1, suffix: '%', label: 'To the treasury' },
];

const ledgerSteps = [
  { title: 'Sign', text: 'Your shadow account signs the order with ML-DSA.' },
  { title: 'Post', text: 'A Nullpools service wallet posts it to the Starknet ledger. No wallet of yours appears.' },
  { title: 'Run', text: 'Any relayer reads the ledger and runs the order on the EVM vault.' },
];

const faqs = [
  { q: 'What is a shadow pool?', a: 'A pool where traders hold pseudonymous accounts inside a shared pool. Onchain, actions come from the vault and its relayers, not from your wallet. Privacy depends on how many people use the vault, and amounts and timing can still be correlated.' },
  { q: 'What does ML-DSA protect?', a: 'Account authorization. Moving funds needs an ML-DSA (FIPS 204) signature. The chains, token contracts and Uniswap still use classical cryptography, so this does not make funds quantum-proof on its own.' },
  { q: 'Can anyone control the vault?', a: 'No. It has no owner, no proxy and no pause. The trade-off is that bugs cannot be patched in place, so upgrades are new vaults you opt into. Issuers with blacklists, such as USDC and USDT, can still freeze the vault’s balance of their token.' },
  { q: 'Who earns fees?', a: 'The 1% swap fee splits 0.1% to the creator, 0.7% to LPs and 0.2% to the treasury. Relayers earn a separate fee signed into your order.' },
  { q: 'Which chains, and can I trade today?', a: `Built for ${activeEvmChains.length} EVM chains, from Ethereum, Base and BNB Chain to Arbitrum, Optimism and Avalanche. Each chain has its own pool and pairs stay on one chain. Anyone can deploy the pool on a chain from their wallet by paying the one-time gas. Robinhood Chain is deployed today, and the Chains page shows every other chain as it opens.` },
  { q: 'What does Starknet do in Nullpools?', a: 'Starknet hosts the public order ledger. Orders signed by shadow accounts are posted there, so any relayer can read and run them on the EVM vault without trusting Nullpools. It holds no funds. It is also the middle stop of the private funding route.' },
  { q: 'How do I become a relayer?', a: 'Open the relayer page, create a relayer wallet, send gas to it and tick the chains you want to serve. A chain switches on only when the wallet holds enough gas for several actions.' },
];

export function Navbar({ home = '' }: { home?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="nav" data-open={open}>
      <a className="nav-brand" href={`${home || ''}${home ? '' : '#top'}` || '/'} onClick={close} aria-label="Nullpools home" data-testid="link-brand-home">
        <span className="nav-logo"><img src="/nullpools-logo.png" alt="" width="22" height="22" /></span>
        <span>Nullpools</span>
      </a>
      <nav className="nav-pill" aria-label="Main navigation">
        {navItems.map((item) => (
          <a key={item.href} href={navHref(home, item.href)} onClick={close} data-testid={`link-nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}>{item.label}</a>
        ))}
      </nav>
      <a className="btn btn-outline nav-cta" href="/app" data-testid="link-nav-explore">Enter Nullpools</a>
      <button className="nav-toggle" type="button" aria-expanded={open} aria-controls="mobile-menu" aria-label="Toggle menu" onClick={() => setOpen(!open)} data-testid="button-menu-toggle">
        <span /><span />
      </button>
      <div className="nav-mobile" id="mobile-menu">
        {navItems.map((item) => <a key={item.href} href={navHref(home, item.href)} onClick={close}>{item.label}</a>)}
        <a className="btn btn-primary" href="/app" onClick={close}>Enter Nullpools</a>
      </div>
    </header>
  );
}

const CODE_BITS = ['0x', 'nonce', 'swap(', 'sig', 'ML-DSA-44', 'fee_bps', 'vault', 'owner', '0x0', 'relay', 'pool', 'mint', 'burn', 'tick', 'amountIn', 'amountOut', 'verify(', 'keccak', 'account', 'deposit', 'order', 'bytes32', 'uint256', 'true', 'false', '=>', '::', '[]', '{}', '();'];
function codeLine(seed: number): string {
  let x = seed * 9301 + 49297;
  const rnd = () => { x = (x * 9301 + 49297) % 233280; return x / 233280; };
  const n = 3 + Math.floor(rnd() * 4);
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rnd();
    parts.push(r < 0.42 ? CODE_BITS[Math.floor(rnd() * CODE_BITS.length)] : r < 0.8 ? `0x${Math.floor(rnd() * 0xffffffff).toString(16).padStart(8, '0')}` : String(Math.floor(rnd() * 9999)));
  }
  return parts.join(' ');
}
/** Soft, blurred columns of random code scrolling behind the hero. No frames, never in front of the headline. */
function CodeField() {
  const cols = useMemo(() => Array.from({ length: 7 }, (_, c) => {
    const lines = Array.from({ length: 34 }, (_, i) => codeLine(c * 101 + i + 7));
    return { lines, dur: 70 + c * 9, delay: -(c * 11) };
  }), []);
  return (
    <div className="code-field">
      {cols.map((col, c) => (
        <div key={c} className="code-col" style={{ '--dur': `${col.dur}s`, animationDelay: `${col.delay}s` } as CSSProperties}>
          <div>{[...col.lines, ...col.lines].map((l, i) => <p key={i}>{l}</p>)}</div>
        </div>
      ))}
    </div>
  );
}

export function HeroScene({ cards = true }: { cards?: boolean }) {
  return (
    <div className="hero-scene" aria-hidden="true">
      <div className="hero-streaks">
        <b /><b /><b />
        <div className="hero-waves"><div className="hero-wave-track">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--p': Math.floor(i / 3) - 1 } as CSSProperties} />)}</div></div>
      </div>
      <div className="hero-dither" />
      {cards && <CodeField />}
    </div>
  );
}

function FaqRain() {
  const lines = useMemo(() => Array.from({ length: 72 }, (_, i) => {
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    const r = seed - Math.floor(seed);
    return { left: `${(i / 72) * 100}%`, h: 24 + r * 76, o: 0.5 + r * 0.5, d: (r * 6).toFixed(2), hot: r > 0.82 };
  }), []);
  return (
    <div className="rain" aria-hidden="true">
      {lines.map((line, i) => <i key={i} className={line.hot ? 'hot' : undefined} style={{ left: line.left, '--h': `${line.h}%`, '--o': line.o, animationDelay: `-${line.d}s` } as CSSProperties} />)}
    </div>
  );
}


const shortChain = (n: string) => n.replace(/ (C-Chain|One|Pacific|Chain)$/, '');
/** Split chains into 3 rows of near-equal printed width. */
function splitRows<T extends { name: string }>(list: readonly T[]): T[][] {
  const w = (c: T) => shortChain(c.name).length + 7;
  const total = list.reduce((n, c) => n + w(c), 0);
  const rows: T[][] = [[], [], []];
  let acc = 0;
  list.forEach((c) => {
    const r = Math.min(2, Math.floor((acc + w(c) / 2) / (total / 3)));
    rows[r].push(c);
    acc += w(c);
  });
  return rows;
}
const chainRows = splitRows(activeEvmChains);

export function Footer({ home = '' }: { home?: string }) {
  return (
    <footer className="footer-wrap">
      <div className="footer-mark" aria-hidden="true" data-reveal>
        <span data-text="Nullpools">Nullpools</span>
      </div>
      <div className="footer">
        <div className="footer-main">
          <a className="nav-brand" href={home || '#top'} aria-label="Nullpools home" data-testid="link-footer-home">
            <span className="nav-logo"><img src="/nullpools-logo.png" alt="" width="22" height="22" /></span><span>Nullpools</span>
          </a>
          <nav className="footer-links" aria-label="Footer navigation">
            {navItems.map((item) => <a key={item.href} href={navHref(home, item.href)}>{item.label}</a>)}
            <a href="/docs/introduction" data-testid="link-footer-docs">Docs</a>
            <a href="/openapi.yaml" data-testid="link-footer-api">API</a>
            <a href="/changelog">Changelog</a>
          </nav>
        </div>
        <div className="footer-bottom">
          <p>Shadow pools. Post-quantum accounts.</p>
          <p className="footer-note"><em>contract not audited yet, try with small amounts first</em></p>
          <div className="footer-social" aria-label="Nullpools on the web">
            <a href="https://x.com/nullpoolsdotcom" target="_blank" rel="noreferrer" aria-label="Nullpools on X" title="X" data-testid="link-footer-x">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" /></svg>
            </a>
            <a href="https://github.com/nullpoolscom" target="_blank" rel="noreferrer" aria-label="Nullpools on GitHub" title="GitHub" data-testid="link-footer-github">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>
            </a>
            <a href="https://t.me/nullpools" target="_blank" rel="noreferrer" aria-label="Nullpools on Telegram" title="Telegram" data-testid="link-footer-telegram">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>
            </a>
            <a href="https://dexscreener.com" target="_blank" rel="noreferrer" aria-label="Nullpools on DEX Screener" title="DEX Screener" data-testid="link-footer-dexscreener">
              <img src="/dexscreener.png" alt="" width="20" height="20" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  useScrollEffects();
  const [openFaq, setOpenFaq] = useState(0);
  const [unit, setUnit] = useState<FeeUnit>('percent');
  const pairsRef = useRef<HTMLElement>(null);
  const activation = useActivation(activeEvmChains);
  const [liveStats, setLiveStats] = useState<LandingStats | null>(null);
  useEffect(() => {
    let on = true;
    fetchStats().then((v) => { if (on) setLiveStats(v); }).catch(() => undefined);
    return () => { on = false; };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = pairsRef.current;
      if (!el) return;
      const vh = window.innerHeight;
      const rect = el.getBoundingClientRect();
      const travel = Math.max(0, rect.height - vh);
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      // enter: starts when the section peeks in, finishes 40% into the pinned travel
      const enter = clamp((vh - rect.top) / (vh + travel * 0.4));
      // exit: blur away over the last 40% of the pinned travel
      const exit = travel > 0 ? clamp((-rect.top - travel * 0.65) / (travel * 0.35)) : 0;
      const out = clamp(window.scrollY / (vh * 0.9));
      root.style.setProperty('--pairs-p', enter.toFixed(3));
      root.style.setProperty('--pairs-x', exit.toFixed(3));
      root.style.setProperty('--hero-out', out.toFixed(3));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
      root.style.removeProperty('--pairs-p');
      root.style.removeProperty('--pairs-x');
      root.style.removeProperty('--hero-out');
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('theme-landing');
    return () => document.documentElement.classList.remove('theme-landing');
  }, []);

  const left = faqs.filter((_, i) => i % 2 === 0);
  const right = faqs.filter((_, i) => i % 2 === 1);
  const renderFaq = (item: (typeof faqs)[number]) => {
    const index = faqs.indexOf(item);
    const open = openFaq === index;
    return (
      <div className={`faq-item${open ? ' is-open' : ''}`} key={item.q}>
        <button type="button" aria-expanded={open} aria-controls={`faq-${index}`} onClick={() => setOpenFaq(open ? -1 : index)} data-testid={`button-faq-${index}`}>
          <span>{item.q}</span><ChevronDown aria-hidden="true" />
        </button>
        <div className="faq-panel" id={`faq-${index}`} role="region"><div><p>{item.a}</p></div></div>
      </div>
    );
  };

  // Chains with a live vault stay pinned at the left and lit; the rest run past on the right. A chain moves left as soon as it is activated.
  const liveChains = activeEvmChains.filter((c) => activation.of(c) === 'active');
  const restChains = activeEvmChains.filter((c) => activation.of(c) !== 'active');
  const num = (n: number | undefined) => (n === undefined ? '—' : wholeNumber.format(n));
  const statItems: StatItem[] = [
    { label: 'TVL', value: liveStats ? compactUsd.format(liveStats.tvlUsd) : '—', note: 'Liquidity in shadow pools, in USD', Icon: Layers },
    { label: 'Shadow pools', value: num(liveStats?.pools), note: 'Pools created on the vault', Icon: CircleDashed },
    { label: 'Feed', value: num(liveStats?.feed), note: 'Signed orders sent to the feed', Icon: Zap },
    { label: 'Relayed', value: num(liveStats?.relayed), note: 'Orders executed by relayers', Icon: Check },
    { label: 'On the ledger', value: num(liveStats?.posted), note: 'Orders posted to the Starknet ledger', Icon: Link2, href: 'https://voyager.online/contract/0x02e783bb4048cc218c921ad426f479ebf3b29c6091e1cc32b00e93f537d688e1#events' },
    { label: 'Chains live', value: liveChains.length > 0 ? String(liveChains.length) : '—', note: `of ${activeEvmChains.length} EVM chains`, Icon: Route },
  ];
  const chainLogo = (c: (typeof activeEvmChains)[number], copy = 0) => {
    const live = activation.of(c) === 'active';
    return <li key={`${copy}-${c.id}`} className={live ? 'is-live' : undefined} title={`${shortChain(c.name)}${live ? ': live' : ''}`}><img src={c.logo} alt={shortChain(c.name)} loading="lazy" /></li>;
  };

  return (
    <main className="landing" id="top">
      <div className="progress-bar" aria-hidden="true" />
      <Navbar />

      <section className="hero hero-calm" aria-labelledby="hero-title">
        <HeroScene />
        <div className="hero-copy">
          <Reveal delay={120}>
            <h1 id="hero-title">Reimagining AMMs for the post-quantum era.</h1>
            <p className="hero-sub">Private shadow pools. Your wallet is not on the trade: an open relayer sends it.</p>
            <ul className="hero-chips"><li>40 EVM chains</li><li>ML-DSA accounts</li><li>Open relayers</li></ul>
          </Reveal>
          <Reveal delay={300}>
            <div className="hero-logos-m" role="group" aria-label="Starknet ecosystem, then supported chains">
              <a className="hlm-ledger" href="https://www.starknet-ecosystem.com/en/projects/5f400438-8e13-4ae6-9547-ee7295115d6d" target="_blank" rel="noreferrer" title="Nullpools on the Starknet ecosystem"><svg className="hlm-ring" viewBox="0 0 100 100" aria-hidden="true"><defs><path id="hlm-ring-path" d="M50,50 m-41,0 a41,41 0 1,1 82,0 a41,41 0 1,1 -82,0" /></defs><text><textPath href="#hlm-ring-path" textLength="256" lengthAdjust="spacing">STARKNET ECOSYSTEM · STARKNET ECOSYSTEM · </textPath></text></svg><img src="/chains/starknet.svg" alt="Starknet" /></a>
              <div className="hlm-rows">
                {[
                  { cls: 'hlm-d', live: liveChains, rest: restChains },
                  { cls: 'hlm-m', live: liveChains.filter((_, i) => i % 2 === 0), rest: restChains.filter((_, i) => i % 2 === 0) },
                  { cls: 'hlm-m rev', live: liveChains.filter((_, i) => i % 2 === 1), rest: restChains.filter((_, i) => i % 2 === 1) },
                ].map(({ cls, live, rest }, r) => (
                  <div key={r} className={`hlm-row ${cls}`}>
                    <ul className="hlm-pin">{live.map((c) => chainLogo(c, 0))}</ul>
                    {rest.length > 0 && (
                      <div className="hlm-run" aria-hidden="true">
                        <ul className="hlm-track">
                          {[0, 1].map((copy) => <Fragment key={copy}>{rest.map((c) => chainLogo(c, copy))}</Fragment>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={360} className="hero-actions">
            <a className="btn btn-glow" href="/docs/introduction" data-testid="link-hero-docs">Documentation <Arrow /></a>
            <a className="btn btn-ghost" href="/become-relayer" data-testid="link-hero-relayer">Become a relayer</a>
          </Reveal>
        </div>
      </section>

      <section className="pairs" ref={pairsRef} aria-labelledby="pairs-title">
        <div className="pairs-inner">
          <div className="pairs-fade">
          <div className="pairs-head">
            <p id="pairs-title">Any EVM chain, any token pair</p>
            <p className="muted">Create a shadow pool and trade from your post-quantum account.</p>
            <div className="chain-rows" aria-label="Supported chains">
              {chainRows.map((row, r) => (
                <div key={r} className={`chain-row${r === 1 ? ' rev' : ''}`}>
                  <ul className="chain-track">
                    {[0, 1].map((copy) => row.map((c) => (
                      <li key={`${copy}-${c.id}`} aria-hidden={copy === 1 ? true : undefined}><img src={c.logo} alt="" width={20} height={20} />{shortChain(c.name)}</li>
                    )))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <ul className="pair-grid" aria-label="Nullpools numbers">
            {statItems.map((stat, i) => <StatCard key={stat.label} stat={stat} index={i} />)}
          </ul>
          </div>
        </div>
      </section>

      <section className="section" id="features" aria-labelledby="features-title">
        <SectionHead title={<span id="features-title">Permissionless, ownerless and secured by post-quantum keys.</span>} />
        <div className="grid-2">
          {featureCards.map((card, index) => (
            <Reveal key={card.title} delay={(index % 2) * 120} className={`card feature-card tone-${card.tone}`}>
              <div className="card-spot" data-spotlight>
                <div className="halftone" aria-hidden="true" />
                <div className="feature-art"><IsoShape kind={card.iso} /></div>
                <div className="feature-body">
                  <card.Icon aria-hidden="true" />
                  <h3>{card.title}</h3>
                  <p>{card.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" id="flow" aria-labelledby="flow-title">
        <Reveal className="steps-head"><h3 id="flow-title">Launch a shadow pool in just 4 steps.</h3></Reveal>
        <ol className="steps">
          {steps.map((step, index) => (
            <Reveal as="li" key={step.title} delay={index * 110} className="step">
              <span className="step-icon"><step.Icon aria-hidden="true" /></span>
              <h4>{step.title}</h4>
              <p>{step.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="section ledger-section" id="ledger" aria-labelledby="ledger-title">
        <Reveal className="steps-head">
          <span className="ledger-mark"><img src="/chains/starknet.svg" alt="" width={44} height={44} /></span>
          <h3 id="ledger-title">Starknet is the order ledger.</h3>
          <p className="muted">Orders land on a public ledger any relayer can read, so running Nullpools never depends on one server.</p>
        </Reveal>
        <ol className="ledger-steps">
          {ledgerSteps.map((step, index) => (
            <Reveal as="li" key={step.title} delay={index * 110} className="ledger-step">
              <span className="ledger-num">{index + 1}</span>
              <h4>{step.title}</h4>
              <p>{step.text}</p>
            </Reveal>
          ))}
        </ol>
        <p className="ledger-note muted">The ledger holds no funds. <a href="https://voyager.online/contract/0x02e783bb4048cc218c921ad426f479ebf3b29c6091e1cc32b00e93f537d688e1#events" target="_blank" rel="noreferrer">View the contract on Voyager</a></p>
      </section>

      <section className="section ui-section" aria-label="Product previews">
        <div className="ui-split">
          <Reveal className="ui-block">
            <h3>Best execution, without the guesswork.</h3>
            <p>Nullpools compares pool liquidity with supported external sources, then the vault executes the route you signed, with the minimum output you set.</p>
            <div className="ui-panel" data-spotlight>
              <div className="ui-panel-head"><b>Route selection</b><span>Comparing sources…</span></div>
              {routeRows.map((row, i) => (
                <div className={`ui-row${row.done ? ' is-done' : ''}${row.dim ? ' is-dim' : ''}`} key={row.name} style={{ '--i': i } as CSSProperties}>
                  <span className="ui-row-name"><row.Icon aria-hidden="true" />{row.name}</span>
                  <span className="ui-row-state">{row.state}{row.done ? <Check aria-hidden="true" /> : row.dim ? null : <LoaderCircle className="spin" aria-hidden="true" />}</span>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={140} className="ui-block">
            <h3>Pool activity you can actually read.</h3>
            <p>See volume, fees, liquidity, and swaps per pool. Creator and LP shares come straight from the pool’s onchain accounting.</p>
            <div className="ui-panel ui-chart" data-spotlight>
              <div className="ui-panel-head"><b>Pool analytics</b></div>
              <div className="legend"><span className="d1">Volume</span><span className="d2">Fees</span><span className="d3">Liquidity</span><span className="d4">Swaps</span></div>
              <div className="bars">
                {bars.map((group, gi) => (
                  <div className="bar-group" key={gi}>
                    {group.map((h, bi) => <i key={bi} className={`b${bi + 1}`} style={{ '--h': `${h}%`, '--d': `${(gi * 4 + bi) * 70}ms` } as CSSProperties} />)}
                  </div>
                ))}
                <div className="bar-tip"><span className="d1">Total fee<b>1%</b></span><span className="d2">Creator<b>0.5%</b></span><span className="d3">LPs<b>0.3%</b></span><span className="d4">Treasury<b>0.2%</b></span></div>
              </div>
              <div className="bar-axis"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span></div>
            </div>
          </Reveal>
        </div>
        <div className="mini-features">
          {miniFeatures.map((item, index) => (
            <Reveal key={item.title} delay={index * 80} className="mini">
              <h4><item.Icon aria-hidden="true" />{item.title}</h4>
              <p>{item.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" id="relayers" aria-labelledby="relayers-title">
        <SectionHead title={<span id="relayers-title">Run a relayer. Earn on every action.</span>}>
          Relayers submit signed orders onchain and keep the fee the user signed. Pick up an order from the Feed or read it straight from the Starknet ledger with your own wallet, or run the relayer around the clock. No permission needed.
        </SectionHead>
        <Reveal className="hero-actions relayers-actions">
          <a className="btn btn-glow" href="/become-relayer" data-testid="link-relayers-become">Become a relayer <Arrow /></a>
        </Reveal>
      </section>

      <section className="section arc-section" id="fees" aria-labelledby="fees-title">
        <div className="arc" aria-hidden="true" />
        <SectionHead title={<span id="fees-title">One flat fee. Three clear shares.</span>}>
          Every swap pays 1% of gross swap output, split by the protocol. Relayers earn a separate fee that you sign into each order: the network gas plus 20%, plus 0.2% of the amount.
        </SectionHead>
        <Reveal className="toggle" delay={80}>
          <div className="toggle-inner" role="tablist" aria-label="Fee display">
            <button role="tab" type="button" aria-selected={unit === 'percent'} className={unit === 'percent' ? 'is-on' : ''} onClick={() => setUnit('percent')} data-testid="button-fee-percent">Per swap</button>
            <button role="tab" type="button" aria-selected={unit === 'usd'} className={unit === 'usd' ? 'is-on' : ''} onClick={() => setUnit('usd')} data-testid="button-fee-usd">Per $10k swap</button>
            <i className="toggle-line" style={{ transform: `translateX(${unit === 'percent' ? 0 : 100}%)` }} />
          </div>
        </Reveal>
        <div className="grid-3 plans">
          {feeRows.map((fee, index) => (
            <Reveal key={fee.name} delay={index * 110} className={`card plan${fee.featured ? ' is-featured' : ''}`}>
              <div className="card-spot" data-spotlight>
                <div className="plan-top"><h3>{fee.name}</h3></div>
                <p className="muted">{fee.text}</p>
                <div className="plan-price"><span key={unit}>{unit === 'percent' ? `${fee.pct.toFixed(1)}%` : `$${Math.round(fee.pct * 100)}`}</span><small>{unit === 'percent' ? 'of gross output' : 'per $10,000 swapped'}</small></div>
                <p className="plan-label">What’s included:</p>
                <ul>{fee.items.map((item) => <li key={item}><Check aria-hidden="true" />{item}</li>)}</ul>
                <a className={`btn plan-btn ${fee.featured ? 'btn-glow' : 'btn-outline'}`} href="/app">Launch a pool <Arrow /></a>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="principles-title">
        <SectionHead title={<span id="principles-title">Built to be verified.</span>} />
        <div className="quote-cols">
          {[0, 1, 2].map((col) => (
            <div className={`quote-col col-${col}`} key={col}>
              {principles.filter((_, i) => i % 3 === col).map((item, i) => (
                <Reveal key={item.tag} delay={col * 90 + i * 120} className="card quote">
                  <p>“{item.text}”</p>
                  <span className="quote-tag"><ShieldCheck aria-hidden="true" />{item.tag}</span>
                </Reveal>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="section stats-section" aria-labelledby="stats-title">
        <Reveal className="stats-statement">
          <h3 id="stats-title">Open pools, an ownerless vault, post-quantum signatures.</h3>
          <span className="stat-chip"><i><ShieldCheck aria-hidden="true" /></i><b>No owner</b><small>no upgrade key</small></span>
        </Reveal>
        <div className="stats">
          {stats.map((stat, index) => (
            <Reveal key={stat.label} delay={index * 90} className="stat">
              <strong><span data-count={stat.value} data-decimals={stat.decimals} data-suffix="">{stat.value.toFixed(stat.decimals)}</span><em>{stat.suffix}</em></strong>
              <span>{stat.label}</span>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section faq-section" id="faq" aria-labelledby="faq-title">
        <FaqRain />
        <SectionHead title={<span id="faq-title">Got questions<br />We’ve got answers.</span>} />
        <Reveal className="faq">
          <div className="faq-col">{left.map(renderFaq)}</div>
          <div className="faq-col">{right.map(renderFaq)}</div>
        </Reveal>
        <Reveal className="faq-note"><p>Need the technical detail? Read the <a href="/docs/introduction">documentation</a>.</p></Reveal>
      </section>

      <section className="section cta" aria-labelledby="cta-title">
        <div className="bowl" aria-hidden="true" />
        <Reveal className="cta-panel">
          <h2 id="cta-title">Launch your token’s shadow pool.</h2>
          <p>Permissionless pools, post-quantum account authorization, and a vault with no owner. Chains open one by one.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="/app" data-testid="link-cta-create">Launch a pool <Arrow /></a>
            <a className="btn btn-ghost" href="/become-relayer" data-testid="link-cta-relayer">Become a relayer</a>
          </div>
        </Reveal>
      </section>

      <Footer />
    </main>
  );
}
