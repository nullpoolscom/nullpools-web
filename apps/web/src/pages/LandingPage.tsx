import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, CircleDashed, Copy, Layers, Link2, LoaderCircle, Route, Scan, Shuffle, ShieldCheck, Zap, Cog } from 'lucide-react';
import type { IconType } from 'react-icons';
import { SiApple, SiBitcoin, SiEthereum, SiNvidia, SiTesla } from 'react-icons/si';
import { useScrollEffects } from '@/hooks/use-scroll-effects';
import './landing.css';

const hookDocs = 'https://developers.uniswap.org/docs/protocols/v4/concepts/hooks';

type TickerPair = readonly [string, string];

const tickerTokens: Record<string, { name: string; Icon?: IconType; fallback: string }> = {
  ETH: { name: 'Ethereum', Icon: SiEthereum, fallback: 'E' },
  USDG: { name: 'USDG', fallback: 'U' },
  NVDA: { name: 'NVIDIA', Icon: SiNvidia, fallback: 'N' },
  PONS: { name: 'PONS', fallback: 'P' },
  AAPL: { name: 'Apple', Icon: SiApple, fallback: 'A' },
  BTC: { name: 'Bitcoin', Icon: SiBitcoin, fallback: 'B' },
  TSLA: { name: 'Tesla', Icon: SiTesla, fallback: 'T' },
};

const tickerRows: { direction: 'right' | 'left'; label: string; pairs: TickerPair[] }[] = [
  {
    direction: 'right',
    label: 'Compatible token pair examples moving left to right',
    pairs: [['ETH', 'USDG'], ['ETH', 'NVDA'], ['ETH', 'PONS'], ['AAPL', 'PONS'], ['ETH', 'BTC'], ['ETH', 'TSLA']],
  },
  {
    direction: 'left',
    label: 'Compatible token pair examples moving right to left',
    pairs: [['USDG', 'PONS'], ['ETH', 'AAPL'], ['PONS', 'BTC'], ['NVDA', 'USDG'], ['TSLA', 'PONS'], ['BTC', 'AAPL']],
  },
];

function TokenMark({ symbol }: { symbol: string }) {
  const token = tickerTokens[symbol];
  const Icon = token.Icon;

  return (
    <span className={`ticker-token-mark ticker-token-mark-${symbol.toLowerCase()}`}>
      {Icon
        ? <Icon role="img" aria-label={`${token.name} logo`} focusable="false" />
        : <span role="img" aria-label={`${token.name} initials`}>{token.fallback}</span>}
    </span>
  );
}

function TickerPairCard({ pair }: { pair: TickerPair }) {
  return (
    <div className="ticker-card" role="listitem">
      <span className="ticker-token">
        <TokenMark symbol={pair[0]} />
        <span>{pair[0]}</span>
      </span>
      <span className="ticker-separator" aria-hidden="true">/</span>
      <span className="ticker-token">
        <TokenMark symbol={pair[1]} />
        <span>{pair[1]}</span>
      </span>
    </div>
  );
}

function TickerRow({ direction, label, pairs }: { direction: 'right' | 'left'; label: string; pairs: TickerPair[] }) {
  return (
    <div className="ticker-viewport" role="group" aria-label={label}>
      <div className={`ticker-track ticker-track-${direction}`}>
        {[0, 1, 2, 3].map((copy) => (
          <div
            className={`ticker-group${copy > 0 ? ' ticker-group-duplicate' : ''}`}
            key={copy}
            role={copy === 0 ? 'list' : 'presentation'}
            aria-hidden={copy === 0 ? undefined : true}
          >
            {pairs.map((pair) => <TickerPairCard key={`${copy}-${pair.join('/')}`} pair={pair} />)}
          </div>
        ))}
      </div>
    </div>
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

function Badge({ children }: { children: string }) {
  return <span className="badge" data-scramble={children}>{children}</span>;
}

function SectionHead({ badge, title, children }: { badge: string; title: ReactNode; children?: ReactNode }) {
  return (
    <Reveal className="section-head">
      <Badge>{badge}</Badge>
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
  { href: '#fees', label: 'Fees' },
  { href: '#faq', label: 'FAQ' },
];

const featureCards: { tone: string; title: string; text: string; iso: 'window' | 'shield' | 'bolt' | 'coin'; Icon: typeof Zap }[] = [
  { tone: 'emerald', iso: 'window', Icon: Layers, title: 'Permissionless pool creation', text: 'Create a pool for any compatible token pair, with its own onchain identity and creator-owned settings.' },
  { tone: 'rose', iso: 'shield', Icon: ShieldCheck, title: 'A separate privacy layer', text: 'Shielded settlement targets STRK20 private notes on Starknet. The integration is planned and is not live yet.' },
  { tone: 'amber', iso: 'bolt', Icon: Zap, title: 'Programmable execution', text: 'Uniswap v4 hooks give every pool its own execution rules, with a flat 1% fee on gross swap output.' },
  { tone: 'blue', iso: 'coin', Icon: Link2, title: 'Community-owned liquidity', text: 'Many independent LPs per pool. Everyone manages their own position and withdraws only what they own.' },
];

const steps = [
  { Icon: Copy, title: 'Create a pool', text: 'Pick a token pair and publish the market, discoverable by pool or token address.' },
  { Icon: Scan, title: 'Aggregate liquidity', text: 'We compare pool liquidity with supported sources and pick an executable route.' },
  { Icon: CircleDashed, title: 'Swap and shield', text: 'The shielded path is implemented but stays disabled until verified end to end.' },
  { Icon: ShieldCheck, title: 'Prove and settle', text: 'STRK20 notes, proofs, nullifiers, and screening complete the target flow.' },
];

const miniFeatures = [
  { Icon: Zap, title: 'Hooks per pool', text: 'Programmable behavior at the pool level.' },
  { Icon: Route, title: 'Cross-source routing', text: 'Nullpools pools, KyberSwap and Matcha when supported.' },
  { Icon: Link2, title: 'Explicit account mapping', text: 'Robinhood wallet maps to a distinct Starknet account.' },
  { Icon: ShieldCheck, title: 'Fail-closed settlement', text: 'Unavailable execution paths stay disabled.' },
];

const routeRows = [
  { Icon: Layers, name: 'Nullpools pool', state: 'Best route', done: true },
  { Icon: Shuffle, name: 'KyberSwap quote', state: 'Compared', done: true },
  { Icon: Route, name: 'Matcha quote', state: 'Quoting', done: false },
  { Icon: Cog, name: 'Shielded settlement', state: 'Disabled', done: false, dim: true },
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
  { tag: 'Fail-closed', text: 'Unavailable execution paths stay disabled until the deployed contracts pass end-to-end verification.' },
  { tag: 'Account mapping', text: 'Your Robinhood wallet and your Starknet account stay distinct and are explicitly mapped.' },
  { tag: 'Community liquidity', text: 'Creators and LPs withdraw only the liquidity they own, with fees from onchain accounting.' },
  { tag: 'Aggregation', text: 'Routing compares valid quotes from Nullpools pools and supported external sources.' },
  { tag: 'Fees', text: 'The 1% swap fee splits 0.5 / 0.3 / 0.2, fixed by the protocol and visible in pool accounting.' },
  { tag: 'Privacy', text: 'Privacy starts only after the private note is confirmed. STRK20 integration is planned, not live.' },
];

const stats = [
  { value: 1, decimals: 0, suffix: '%', label: 'Total swap fee' },
  { value: 0.5, decimals: 1, suffix: '%', label: 'To the creator' },
  { value: 0.3, decimals: 1, suffix: '%', label: 'To the LPs' },
  { value: 0.2, decimals: 1, suffix: '%', label: 'To the treasury' },
];

const faqs = [
  { q: 'Can I make private swaps today?', a: 'Not end to end. The shielded path (Robinhood Chain to Starknet and STRK20) is implemented in code, but mainnet trading stays disabled until the deployed contracts and the private-credit lifecycle are verified.' },
  { q: 'Who earns the swap fee?', a: 'A flat 1% of gross swap output is split 0.5% to the pool creator, 0.3% to liquidity providers, and 0.2% to the treasury.' },
  { q: 'Which networks and assets are supported?', a: 'Support depends on verified integrations. The network picker shows what is available now, and anything unavailable is marked as such instead of hidden.' },
  { q: 'Do I need a Starknet wallet?', a: 'Your Robinhood wallet and your Starknet (STRK20) account are separate and explicitly mapped. The shielded flow needs the Starknet side; public pool trading does not.' },
  { q: 'How are routes chosen?', a: 'The aggregator compares valid quotes from Nullpools pools and supported external sources, then executes a supported route. Availability depends on the pair and the transaction.' },
  { q: 'Where do I read how hooks work?', a: 'Pool behavior is built on Uniswap v4 hooks. The official hooks documentation is linked from the call to action below.' },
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
      <a className="btn btn-outline nav-cta" href="/exchange" data-testid="link-nav-explore">Create a pool</a>
      <button className="nav-toggle" type="button" aria-expanded={open} aria-controls="mobile-menu" aria-label="Toggle menu" onClick={() => setOpen(!open)} data-testid="button-menu-toggle">
        <span /><span />
      </button>
      <div className="nav-mobile" id="mobile-menu">
        {navItems.map((item) => <a key={item.href} href={item.href} onClick={close}>{item.label}</a>)}
        <a className="btn btn-primary" href="/exchange" onClick={close}>Create a pool</a>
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
          <Reveal><Badge>Permissionless privacy pools</Badge></Reveal>
          <Reveal delay={120}><h1 id="hero-title">The privacy pool factory.</h1></Reveal>
          <Reveal delay={240}>
            <p>Launch a market for any token. Create a pool, add liquidity, and earn fees while anyone can swap without being tracked. Shielded settlement is rolling out; unavailable paths stay disabled.</p>
          </Reveal>
          <Reveal delay={360} className="hero-actions">
            <a className="btn btn-glow" href="/exchange" data-testid="link-hero-markets">Create a pool <Arrow /></a>
            <a className="btn btn-ghost" href="#flow" data-testid="link-hero-flow">See how it works</a>
          </Reveal>
        </div>
      </section>

      <section className="logos" aria-labelledby="pairs-title">
        <Reveal className="logos-head">
          <p id="pairs-title">Compatible token pairs, open to create.</p>
          <p className="muted">Crypto assets and supported tokenized assets where permitted.</p>
        </Reveal>
        <div className="ticker-stack">
          {tickerRows.map((row) => <TickerRow key={row.direction} {...row} />)}
        </div>
      </section>

      <section className="section" id="features" aria-labelledby="features-title">
        <SectionHead badge="Features" title={<span id="features-title">Supercharge your market with Nullpools.</span>} />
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
        <Reveal className="steps-head"><h3 id="flow-title">Launch a market in just 4 steps.</h3></Reveal>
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
            <p>Nullpools compares pool liquidity with supported external sources, then executes a route that fits the transaction’s settlement requirements.</p>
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
              <div className="ui-panel-head"><b>Pool analytics</b><span className="live">Preview</span></div>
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

      <section className="section arc-section" id="fees" aria-labelledby="fees-title">
        <div className="arc" aria-hidden="true" />
        <SectionHead badge="Transparent fees" title={<span id="fees-title">One flat fee. Three clear shares.</span>}>
          Every swap pays 1% of gross swap output. The split is fixed by the protocol.
        </SectionHead>
        <Reveal className="toggle" delay={80}>
          <div className="toggle-inner" role="tablist" aria-label="Fee display">
            <button role="tab" type="button" aria-selected={unit === 'percent'} className={unit === 'percent' ? 'is-on' : ''} onClick={() => setUnit('percent')} data-testid="button-fee-percent">Per swap</button>
            <button role="tab" type="button" aria-selected={unit === 'usd'} className={unit === 'usd' ? 'is-on' : ''} onClick={() => setUnit('usd')} data-testid="button-fee-usd">Per $10k <em className="pill">example</em></button>
            <i className="toggle-line" style={{ transform: `translateX(${unit === 'percent' ? 0 : 100}%)` }} />
          </div>
        </Reveal>
        <div className="grid-3 plans">
          {feeRows.map((fee, index) => (
            <Reveal key={fee.name} delay={index * 110} className={`card plan${fee.featured ? ' is-featured' : ''}`}>
              <div className="card-spot" data-spotlight>
                <div className="plan-top"><h3>{fee.name}</h3>{fee.featured ? <span className="pill">Largest LP share</span> : null}</div>
                <p className="muted">{fee.text}</p>
                <div className="plan-price"><span key={unit}>{unit === 'percent' ? `${fee.pct.toFixed(1)}%` : `$${Math.round(fee.pct * 100)}`}</span><small>{unit === 'percent' ? 'of gross output' : 'per $10,000 swapped'}</small></div>
                <p className="plan-label">What’s included:</p>
                <ul>{fee.items.map((item) => <li key={item}><Check aria-hidden="true" />{item}</li>)}</ul>
                <a className={`btn plan-btn ${fee.featured ? 'btn-glow' : 'btn-outline'}`} href="/exchange">Create a pool <Arrow /></a>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="principles-title">
        <SectionHead badge="Design principles" title={<span id="principles-title">Built to be verified.</span>} />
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
          <h3 id="stats-title">Open markets, transparent accounting, privacy verified before it is enabled.</h3>
          <span className="stat-chip"><i><ShieldCheck aria-hidden="true" /></i><b>Fail-closed</b><small>by default</small></span>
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
        <SectionHead badge="FAQs" title={<span id="faq-title">Got questions<br />We’ve got answers.</span>} />
        <Reveal className="faq">
          <div className="faq-col">{left.map(renderFaq)}</div>
          <div className="faq-col">{right.map(renderFaq)}</div>
        </Reveal>
        <Reveal className="faq-note"><p>Need the technical detail? Read the <a href={hookDocs} target="_blank" rel="noreferrer">Uniswap v4 hooks documentation</a>.</p></Reveal>
      </section>

      <section className="section cta" aria-labelledby="cta-title">
        <div className="bowl" aria-hidden="true" />
        <Reveal className="cta-panel">
          <Badge>Get started</Badge>
          <h2 id="cta-title">Launch your token’s private market.</h2>
          <p>Explore permissionless markets, Uniswap v4 hooks, and liquidity aggregation. STRK20 settlement is planned; cross-chain private swaps are not available yet.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="/exchange" data-testid="link-cta-create">Create a pool <Arrow /></a>
            <a className="btn btn-ghost" href={hookDocs} target="_blank" rel="noreferrer" data-testid="link-cta-hooks-docs">Read hooks documentation</a>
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
            </nav>
          </div>
          <div className="footer-bottom">
            <p>Permissionless markets. Shielded settlement.</p>
            <span>Create → Aggregate → Swap → Shield → Prove → Settle</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
