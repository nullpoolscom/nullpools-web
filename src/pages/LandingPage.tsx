import { activeEvmChains } from '../lib/evmChains';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, CircleDashed, Copy, Layers, Link2, LoaderCircle, Route, Scan, Shuffle, ShieldCheck, Zap } from 'lucide-react';
import type { IconType } from 'react-icons';
import { SiApple, SiBitcoin, SiEthereum, SiNvidia, SiTesla } from 'react-icons/si';
import { useScrollEffects } from '@/hooks/use-scroll-effects';
import './landing.css';

const hookDocs = 'https://developers.uniswap.org/docs/protocols/v4/concepts/hooks';

type TickerPair = readonly [string, string];

const tickerTokens: Record<string, { name: string; Icon?: IconType; img?: string; fallback: string }> = {
  ETH: { name: 'Ethereum', Icon: SiEthereum, fallback: 'E' },
  USDG: { name: 'USDG', img: '/tokens/usdg.png', fallback: 'U' },
  NVDA: { name: 'NVIDIA', Icon: SiNvidia, fallback: 'N' },
  PONS: { name: 'PONS', img: '/tokens/pons.png', fallback: 'P' },
  AAPL: { name: 'Apple', Icon: SiApple, fallback: 'A' },
  BTC: { name: 'Bitcoin', Icon: SiBitcoin, fallback: 'B' },
  TSLA: { name: 'Tesla', Icon: SiTesla, fallback: 'T' },
};

/** A short, curated set. Any pair can be created; these are examples. */
const featuredPairs: readonly TickerPair[] = [['ETH', 'BTC'], ['ETH', 'TSLA'], ['ETH', 'USDG'], ['USDG', 'PONS'], ['BTC', 'AAPL'], ['ETH', 'NVDA']];

function TokenMark({ symbol }: { symbol: string }) {
  const token = tickerTokens[symbol];
  const Icon = token.Icon;

  return (
    <span className={`ticker-token-mark ticker-token-mark-${symbol.toLowerCase()}`}>
      {token.img
        ? <img src={token.img} alt={`${token.name} logo`} width={32} height={32} loading="lazy" decoding="async" />
        : Icon
        ? <Icon role="img" aria-label={`${token.name} logo`} focusable="false" />
        : <span role="img" aria-label={`${token.name} initials`}>{token.fallback}</span>}
    </span>
  );
}

function PairCard({ pair, index, side }: { pair: TickerPair; index: number; side: 'l' | 'r' }) {
  return (
    <li className={`sz-pair sz-pair-${side}`} style={{ '--i': index } as CSSProperties}>
      <span className="ticker-token"><TokenMark symbol={pair[0]} /><span>{pair[0]}</span></span>
      <span className="ticker-separator" aria-hidden="true">/</span>
      <span className="ticker-token"><TokenMark symbol={pair[1]} /><span>{pair[1]}</span></span>
    </li>
  );
}

/** Thousands of tiny particles falling around a dark core. Drawn on a canvas; scroll sets zoom and tilt through CSS variables. */
function VortexDust() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.innerWidth < 900;
    const count = small ? 3000 : 8000;
    const rmin = 0.46;
    const rmax = 1.0;
    const tint = [[116, 216, 135], [116, 216, 135], [120, 230, 150], [214, 255, 220], [255, 129, 44], [255, 170, 100]];
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    const born = (initial: boolean) => {
      const u = Math.random();
      const r = initial ? rmin + (rmax - rmin) * u * u : rmax * (0.92 + Math.random() * 0.1);
      const arm = Math.floor(Math.random() * 5);
      const diffuse = Math.random() < 0.38;
      return {
        r,
        th: diffuse ? Math.random() * Math.PI * 2 : (arm * Math.PI * 2) / 5 + 3.2 * Math.log(r / rmin) + gauss() * 0.55,
        sz: 0.7 + Math.random() * 1.5,
        a: 0.35 + Math.random() * 0.65,
        c: tint[Math.floor(Math.random() * tint.length)]!,
      };
    };
    const dust = Array.from({ length: count }, () => born(true));
    let W = 0; let H = 0; let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const num = (k: string) => parseFloat(root.style.getPropertyValue(k)) || 0;
    let raf = 0; let last = performance.now(); let visible = true;
    const draw = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const enter = reduce ? 1 : num('--sz-enter'); const dive = num('--sz-dive'); const out = num('--sz-out');
      const alpha = enter * (1 - out * 0.96);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (alpha > 0.01) {
        const mobile = W <= 900;
        const D = mobile ? Math.min(W * 0.78, H * 0.38) : Math.min(W * 0.5, H * 0.52);
        const R0 = D / 2;
        const scale = 0.5 + enter * 0.5 + dive * 3.9 - out * 2.6;
        const squash = Math.max(0.25, Math.cos(out * 1.26));
        const cx = W / 2; const cy = H * (mobile ? 0.25 : 0.41);
        ctx.globalCompositeOperation = 'lighter';
        const grow = 1 + Math.max(0, scale - 1) * 0.18;
        for (const p of dust) {
          if (!reduce) {
            p.th += (dt * 0.62) / Math.pow(p.r / rmin, 1.5);
            p.r -= dt * 0.012 * (1 + dive * 2);
            if (p.r < rmin) Object.assign(p, born(false));
          }
          const rr = p.r * R0 * scale;
          const x = cx + Math.cos(p.th) * rr; const y = cy + Math.sin(p.th) * rr * squash;
          if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
          const near = 1 - (p.r - rmin) / (rmax - rmin);
          const al = Math.min(1, p.a * (0.4 + near * 0.9) * alpha);
          const s = p.sz * grow * (0.7 + near * 0.6);
          ctx.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${al.toFixed(3)})`;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (!reduce && visible) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); }
    });
    io.observe(canvas);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="vx-dust" aria-hidden="true" />;
}

function Vortex() {
  return (
    <>
      <VortexDust />
      <div className="vx" aria-hidden="true"><i className="vx-core" /></div>
    </>
  );
}

/** The dark dimension behind the token-pair section. Purely visual; its reveal is driven by scroll. */
function ShadowBackdrop() {
  const motes = useMemo(() => Array.from({ length: 30 }, (_, i) => {
    const r = (n: number) => { const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    return { left: `${(r(1) * 100).toFixed(1)}%`, size: `${(1.5 + r(2) * 2.5).toFixed(1)}px`, delay: `${(-r(3) * 16).toFixed(1)}s`, dur: `${(11 + r(4) * 12).toFixed(1)}s`, warm: r(5) > 0.82 };
  }), []);
  return (
    <>
      <div className="sz-bg" aria-hidden="true"><div className="sz-bg-in">
        <i className="sz-fog sz-fog-a" /><i className="sz-fog sz-fog-b" /><i className="sz-fog sz-fog-c" />
        <i className="sz-beam sz-beam-a" /><i className="sz-beam sz-beam-b" /><i className="sz-beam sz-beam-c" />
        <div className="sz-floor" />
        <div className="sz-motes">{motes.map((m, i) => <b key={i} className={m.warm ? 'warm' : undefined} style={{ left: m.left, width: m.size, height: m.size, animationDelay: m.delay, animationDuration: m.dur }} />)}</div>
        <div className="sz-scan" /><div className="sz-vignette" />
      </div></div>
      <div className="sz-ring sz-ring-in" aria-hidden="true" />
      <div className="sz-ring sz-ring-out" aria-hidden="true" />
      <div className="sz-flare" aria-hidden="true" />
    </>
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


function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li' | 'article' }) {
  return (
    <Tag className={`reveal ${className}`} data-reveal style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </Tag>
  );
}

function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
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
  { href: '#features', label: 'Architecture' },
  { href: '#flow', label: 'Protocol flow' },
  { href: '#relayers', label: 'Relayers' },
  { href: '#fees', label: 'Fees' },
  { href: '#faq', label: 'FAQ' },
];

const featureCards: { tone: string; title: string; text: string; iso: 'window' | 'shield' | 'bolt' | 'coin'; Icon: typeof Zap }[] = [
  { tone: 'emerald', iso: 'window', Icon: Layers, title: 'Permissionless shadow markets', text: 'Create a market for any token pair on a supported EVM chain. No listing, no approval, creator-owned fee share.' },
  { tone: 'rose', iso: 'shield', Icon: ShieldCheck, title: 'Post-quantum authorization', text: 'Accounts are keyed by ML-DSA (FIPS 204) public keys. Every withdrawal, swap and liquidity action needs a valid ML-DSA signature.' },
  { tone: 'amber', iso: 'bolt', Icon: Zap, title: 'A vault with no owner', text: 'One shared vault per chain with no owner, no proxy, no pause and no admin. Only the account’s own signature moves funds.' },
  { tone: 'blue', iso: 'coin', Icon: Link2, title: 'Open relayer network', text: 'Anyone with gas can relay signed orders and earn a fee. You can always submit your own order if no relayer picks it up.' },
];

const steps = [
  { Icon: Copy, title: 'Create a market', text: 'Pick a token pair on one chain and publish the market, discoverable by pool or token address.' },
  { Icon: Scan, title: 'Deposit to the vault', text: 'Move any token into the shared vault. Your balance belongs to your ML-DSA account.' },
  { Icon: CircleDashed, title: 'Sign and swap', text: 'Sign the order in your browser. The vault executes the route you chose, with your minimum output.' },
  { Icon: ShieldCheck, title: 'A relayer settles', text: 'Any relayer submits it onchain for a small fee. Every action gets its own transaction hash.' },
];

const miniFeatures = [
  { Icon: Zap, title: 'Hooks per pool', text: 'Programmable behavior at the pool level.' },
  { Icon: Route, title: 'Cross-source routing', text: 'Nullpools pools, KyberSwap and Matcha when supported.' },
  { Icon: Link2, title: 'One account, every chain', text: 'One ML-DSA seed gives the same account id on each chain.' },
  { Icon: ShieldCheck, title: 'No upgrade key', text: 'New versions are new vaults. You choose whether to move.' },
];

const routeRows = [
  { Icon: Layers, name: 'Nullpools pool', state: 'Best route', done: true },
  { Icon: Shuffle, name: 'KyberSwap quote', state: 'Compared', done: true },
  { Icon: Route, name: 'Matcha quote', state: 'Quoting', done: false },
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
  { tag: 'Honest privacy', text: 'Accounts are pseudonymous inside a shared vault. Privacy grows with the number of people using it.' },
  { tag: 'Open relaying', text: 'Anyone can relay an order. Relayers hold no custody and cannot change what you signed.' },
  { tag: 'Fees', text: 'The 1% swap fee splits 0.5 / 0.3 / 0.2. The relayer fee is signed into your order and capped at 1%.' },
  { tag: 'Fail-closed', text: 'A chain goes live only after its vault is deployed and audited. Until then it is marked coming soon.' },
];

const stats = [
  { value: 1, decimals: 0, suffix: '%', label: 'Total swap fee' },
  { value: 0.5, decimals: 1, suffix: '%', label: 'To the creator' },
  { value: 0.3, decimals: 1, suffix: '%', label: 'To the LPs' },
  { value: 0.2, decimals: 1, suffix: '%', label: 'To the treasury' },
];

const faqs = [
  { q: 'What is a shadow market?', a: 'A market where traders hold pseudonymous accounts inside a shared vault. Onchain, actions come from the vault and its relayers, not from your wallet. Privacy depends on how many people use the vault, and amounts and timing can still be correlated.' },
  { q: 'What does ML-DSA protect?', a: 'Account authorization. Moving funds needs an ML-DSA (FIPS 204) signature. The chains, token contracts and Uniswap still use classical cryptography, so this does not make funds quantum-proof on its own.' },
  { q: 'Can anyone control the vault?', a: 'No. It has no owner, no proxy and no pause. The trade-off is that bugs cannot be patched in place, so upgrades are new vaults you opt into. Issuers with blacklists, such as USDC and USDT, can still freeze the vault’s balance of their token.' },
  { q: 'Who earns fees?', a: 'The 1% swap fee splits 0.5% to the creator, 0.3% to LPs and 0.2% to the treasury. Relayers earn a separate fee signed into your order, 0.1% by default and capped at 1%.' },
  { q: 'Which chains, and can I trade today?', a: 'Built for Robinhood Chain, Ethereum, HyperEVM, Elysium, BNB Chain, Base and Polygon, with more coming soon. Each chain has its own vault and pairs stay on one chain. Nothing is live yet: the contracts are unaudited and a chain opens only after its vault is deployed and audited.' },
  { q: 'How do I become a relayer?', a: 'Open the relayer page, create a relayer wallet, send gas to it and tick the chains you want to serve. A chain switches on only when the wallet holds enough gas for several actions.' },
];

function Navbar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="nav" data-open={open}>
      <a className="nav-brand" href="#top" onClick={close} aria-label="Nullpools home" data-testid="link-brand-home">
        <span className="nav-logo"><img src="/nullpools-logo.png" alt="" width="22" height="22" /></span>
        <span>Nullpools</span>
      </a>
      <nav className="nav-pill" aria-label="Main navigation">
        {navItems.map((item) => (
          <a key={item.href} href={item.href} onClick={close} data-testid={`link-nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}>{item.label}</a>
        ))}
      </nav>
      <a className="btn btn-outline nav-cta" href="/app" data-testid="link-nav-explore">Launch a market</a>
      <button className="nav-toggle" type="button" aria-expanded={open} aria-controls="mobile-menu" aria-label="Toggle menu" onClick={() => setOpen(!open)} data-testid="button-menu-toggle">
        <span /><span />
      </button>
      <div className="nav-mobile" id="mobile-menu">
        {navItems.map((item) => <a key={item.href} href={item.href} onClick={close}>{item.label}</a>)}
        <a className="btn btn-primary" href="/app" onClick={close}>Launch a market</a>
      </div>
    </header>
  );
}

function HeroScene() {
  return (
    <div className="hero-scene" aria-hidden="true">
      <div className="hero-streaks"><b /><b /><b /><i /><i /><i /></div>
      <div className="hero-dither" />
      <div className="float-card float-card-a">
        <span className="fc-avatar" /><span className="fc-line w60" /><span className="fc-line w40" />
        <span className="fc-toggle"><b /><i /></span>
        <span className="fc-block" /><span className="fc-line w80" /><span className="fc-line w50" />
      </div>
      <div className="float-card float-card-b"><span className="fc-avatar sm" /><span className="fc-lines"><i className="w60" /><i className="w90" /><i className="w70" /></span></div>
      <div className="float-card float-card-c"><span className="fc-block" /><span className="fc-line w80" /><span className="fc-line w50" /></div>
      <div className="float-card float-card-d"><span className="fc-toggle"><b /><i /></span></div>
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

export default function LandingPage() {
  useScrollEffects();
  const [openFaq, setOpenFaq] = useState(0);
  const [unit, setUnit] = useState<FeeUnit>('percent');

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

  return (
    <main className="landing" id="top">
      <div className="progress-bar" aria-hidden="true" />
      <Navbar />

      <section className="hero" aria-labelledby="hero-title">
        <HeroScene />
        <div className="hero-copy">
          <Reveal delay={120}><h1 id="hero-title">Permissionless privacy pools factory. <span className="hero-line2">Launch a shadow market for any token.</span></h1></Reveal>
          <Reveal delay={240}>
            <p>Nullpools is a permissionless privacy pools factory. Anyone can launch a shadow market for any token on EVM chains. Your trading account is a post-quantum ML-DSA key kept separate from your wallet, and your funds sit in a shared vault with no owner and no way to change its code.</p>
          </Reveal>
          <Reveal delay={360} className="hero-actions">
            <a className="btn btn-glow" href="/app" data-testid="link-hero-markets">Launch a market <Arrow /></a>
            <a className="btn btn-ghost" href="/app#network" data-testid="link-hero-relayer">Become a relayer</a>
          </Reveal>
        </div>
      </section>

      <section className="shadow-zone" aria-labelledby="pairs-title">
        <ShadowBackdrop />
        <div className="sz-pin">
          <div className="sz-stage">
            <Vortex />
            <ul className="sz-pairs sz-pairs-l" aria-label="Example token pairs">
              {featuredPairs.slice(0, 3).map((pair, i) => <PairCard key={pair.join('/')} pair={pair} index={i} side="l" />)}
            </ul>
            <ul className="sz-pairs sz-pairs-r" aria-label="More example token pairs">
              {featuredPairs.slice(3).map((pair, i) => <PairCard key={pair.join('/')} pair={pair} index={i} side="r" />)}
            </ul>
            <div className="sz-copy sz-copy-1">
              <h2 id="pairs-title">Any token pair, open to create.</h2>
              <p>Pick two tokens on one chain and publish the market. Nobody has to approve it.</p>
            </div>
            <div className="sz-copy sz-copy-2">
              <h3>Each chain has its own vault.</h3>
              <p>Pairs stay on one chain. More chains coming soon.</p>
              <ul className="chain-logos" aria-label="Supported chains">
                {activeEvmChains.map((c) => (
                  <li key={c.id}><img src={c.logo} alt="" width={22} height={22} />{c.name}</li>
                ))}
                <li className="soon">More coming soon</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="features" aria-labelledby="features-title">
        <SectionHead title={<span id="features-title">Built for creators, private by design.</span>} />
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
        <Reveal className="steps-head"><h3 id="flow-title">Launch a shadow market in just 4 steps.</h3></Reveal>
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
          Relayers submit signed orders onchain and keep the fee the user signed. Fund a wallet with gas, pick your chains, and start serving. No permission needed.
        </SectionHead>
        <Reveal className="hero-actions relayers-actions">
          <a className="btn btn-glow" href="/app#network" data-testid="link-relayers-become">Become a relayer <Arrow /></a>
        </Reveal>
      </section>

      <section className="section arc-section" id="fees" aria-labelledby="fees-title">
        <div className="arc" aria-hidden="true" />
        <SectionHead title={<span id="fees-title">One flat fee. Three clear shares.</span>}>
          Every swap pays 1% of gross swap output, split by the protocol. Relayers earn a separate fee that you sign into each order, 0.1% by default and never more than 1%.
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
                <a className={`btn plan-btn ${fee.featured ? 'btn-glow' : 'btn-outline'}`} href="/app">Launch a market <Arrow /></a>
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
          <h3 id="stats-title">Open markets, an ownerless vault, post-quantum signatures.</h3>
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
        <Reveal className="faq-note"><p>Need the technical detail? Read the <a href={hookDocs} target="_blank" rel="noreferrer">Uniswap v4 hooks documentation</a>.</p></Reveal>
      </section>

      <section className="section cta" aria-labelledby="cta-title">
        <div className="bowl" aria-hidden="true" />
        <Reveal className="cta-panel">
          <h2 id="cta-title">Launch your token’s shadow market.</h2>
          <p>Permissionless markets, post-quantum account authorization, and a vault with no owner. Chains open one by one after audit.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="/app" data-testid="link-cta-create">Launch a market <Arrow /></a>
            <a className="btn btn-ghost" href="/app#network" data-testid="link-cta-relayer">Become a relayer</a>
          </div>
        </Reveal>
      </section>

      <footer className="footer-wrap">
        <div className="footer-mark" aria-hidden="true" data-reveal>
          <span data-text="Nullpools">Nullpools</span>
        </div>
        <div className="footer">
          <div className="footer-main">
            <a className="nav-brand" href="#top" aria-label="Nullpools home" data-testid="link-footer-home">
              <span className="nav-logo"><img src="/nullpools-logo.png" alt="" width="22" height="22" /></span><span>Nullpools</span>
            </a>
            <nav className="footer-links" aria-label="Footer navigation">
              {navItems.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
              <a href={hookDocs} target="_blank" rel="noreferrer" data-testid="link-footer-hooks-docs">Uniswap v4 hooks</a>
              <a href="/changelog">Changelog</a>
            </nav>
          </div>
          <div className="footer-bottom">
            <p>Shadow markets. Post-quantum accounts.</p>
            <span>Create → Deposit → Sign → Relay → Settle</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
