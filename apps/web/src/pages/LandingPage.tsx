import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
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


type Tone = 'emerald' | 'amber' | 'blue' | 'rose';

function Reveal({ children, delay = 0, className = '', as: Tag = 'div' }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li' | 'article' }) {
  return (
    <Tag className={`reveal ${className}`} data-reveal style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </Tag>
  );
}

function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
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

const navItems = [
  { href: '#features', label: 'Architecture' },
  { href: '#flow', label: 'Protocol flow' },
  { href: '#fees', label: 'Fees' },
  { href: '#faq', label: 'FAQ' },
];

const featureCards: { tone: Tone; title: string; text: string; glyph: 'pool' | 'hooks' | 'liquidity' | 'privacy' | 'settlement' }[] = [
  { tone: 'emerald', glyph: 'pool', title: 'Permissionless pool creation', text: 'Create a pool for any compatible token pair. Each pool gets a unique identity, an onchain registry entry, and creator-owned settings.' },
  { tone: 'rose', glyph: 'hooks', title: 'Programmable execution', text: 'Uniswap v4 hooks let each pool carry its own execution rules, with a fixed 1% fee on gross swap output.' },
  { tone: 'amber', glyph: 'liquidity', title: 'Community-owned liquidity', text: 'Many independent LPs per pool. Everyone manages their own position and withdraws only what they own.' },
  { tone: 'blue', glyph: 'privacy', title: 'A separate privacy layer', text: 'Shielded settlement targets STRK20 private notes on Starknet. The integration is planned and is not live yet.' },
];

const steps = [
  { title: 'Create a pool', text: 'Pick a compatible token pair and publish the market. It becomes discoverable by pool address or token contract.' },
  { title: 'Aggregate liquidity', text: 'The router compares pool liquidity with supported external sources and picks an executable route.' },
  { title: 'Swap and shield', text: 'The shielded path is implemented in code but stays disabled until the deployed contracts pass end-to-end verification.' },
  { title: 'Prove and settle', text: 'The target flow uses STRK20 notes, proofs, nullifiers, and screening. Withdrawals are not integrated yet.' },
];

const checklist = [
  { title: 'Hooks per pool', text: 'Programmable behavior at the pool level.' },
  { title: 'Cross-source routing', text: 'Nullpools pools, KyberSwap and Matcha when supported.' },
  { title: 'Explicit account mapping', text: 'Your Robinhood wallet maps to a distinct Starknet account.' },
  { title: 'Fail-closed settlement', text: 'Unavailable execution paths stay disabled.' },
];

const fees: { name: string; value: number; text: string; featured?: boolean; items: string[] }[] = [
  { name: 'Creator', value: 0.5, text: 'Paid to the pool creator on every swap.', items: ['Share of the 1% swap fee', 'Set by the protocol, not the pool', 'Accrues per pool'] },
  { name: 'Liquidity providers', value: 0.3, featured: true, text: 'Split between independent LPs in proportion to their positions.', items: ['Proportional to your position', 'Withdraw only what you own', 'Accounting settled onchain'] },
  { name: 'Treasury', value: 0.2, text: 'Funds protocol development and operations.', items: ['Share of the 1% swap fee', 'Taken from gross swap output', 'Visible in the pool accounting'] },
];

const stats = [
  { value: 1, decimals: 0, suffix: '%', label: 'Total swap fee' },
  { value: 0.5, decimals: 1, suffix: '%', label: 'To the creator' },
  { value: 0.3, decimals: 1, suffix: '%', label: 'To the LPs' },
  { value: 0.2, decimals: 1, suffix: '%', label: 'To the treasury' },
];

const faqs = [
  { q: 'Can I make private swaps today?', a: 'Not end to end. The shielded path (Robinhood Chain to Starknet and STRK20) is implemented in code, but mainnet trading stays disabled until the deployed contracts and the private-credit lifecycle are verified.' },
  { q: 'Which networks and assets are supported?', a: 'Support depends on verified integrations. The network picker shows what is available now, and anything unavailable is marked as such instead of hidden.' },
  { q: 'Who earns the swap fee?', a: 'A flat 1% of gross swap output is split 0.5% to the pool creator, 0.3% to liquidity providers, and 0.2% to the treasury.' },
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

export default function LandingPage() {
  useScrollEffects();
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    document.documentElement.classList.add('theme-landing');
    return () => document.documentElement.classList.remove('theme-landing');
  }, []);

  return (
    <main className="landing" id="top">
      <div className="progress-bar" aria-hidden="true" />
      <Navbar />

      <section className="hero" aria-labelledby="hero-title">
        <HeroScene />
        <div className="hero-copy">
          <Reveal><Badge>Permissionless privacy pools</Badge></Reveal>
          <Reveal delay={80}><h1 id="hero-title">The privacy pool factory.</h1></Reveal>
          <Reveal delay={160}>
            <p>Launch a market for any token. Create a pool, add liquidity, and earn fees while anyone can swap without being tracked. Shielded settlement is rolling out; unavailable paths stay disabled.</p>
          </Reveal>
          <Reveal delay={240} className="hero-actions">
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
        <SectionHead badge="Architecture" title={<span id="features-title">Everything a market needs, nothing it doesn’t.</span>} />
        <div className="grid-2">
          {featureCards.map((card, index) => (
            <Reveal key={card.title} delay={(index % 2) * 90} className={`card feature-card tone-${card.tone}`}>
              <div className="card-spot" data-spotlight>
                <div className="halftone" aria-hidden="true" />
                <div className="feature-art" aria-hidden="true"><ArchitectureGlyph type={card.glyph} /></div>
                <div className="feature-body">
                  <h3>{card.title}</h3>
                  <p>{card.text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" id="flow" aria-labelledby="flow-title">
        <SectionHead badge="Protocol flow" title={<span id="flow-title">Create. Aggregate. Swap. Shield. Prove. Settle.</span>}>
          Permissionless markets are the foundation, hooks add programmable execution, aggregation connects liquidity, and zero-knowledge settlement is a distinct privacy layer.
        </SectionHead>
        <ol className="steps">
          {steps.map((step, index) => (
            <Reveal as="li" key={step.title} delay={index * 100} className="step">
              <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="section split" aria-labelledby="split-title">
        <Reveal className="card split-card" >
          <div className="card-spot" data-spotlight>
            <h3 id="split-title">Best execution across sources.</h3>
            <p>Nullpools pools, KyberSwap, and Matcha are compared on valid quotes. When a pool cannot fill a trade alone, routing looks for another path that fits the transaction’s settlement requirements.</p>
            <div className="route-mini" aria-hidden="true">
              <span>Nullpools</span><span>KyberSwap</span><span>Matcha</span>
              <i className="route-beam" />
              <b>Best route</b>
            </div>
          </div>
        </Reveal>
        <Reveal delay={120} className="card split-card">
          <div className="card-spot" data-spotlight>
            <h3>Two accounts, explicitly mapped.</h3>
            <p>Your Robinhood wallet and your STRK20 account stay distinct. The settlement message carries the mapped Starknet recipient, and privacy starts only after the private note is confirmed.</p>
            <div className="map-mini" aria-hidden="true">
              <span>Robinhood wallet</span><i /><span>Starknet account</span>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="section" aria-label="Principles">
        <div className="checklist">
          {checklist.map((item, index) => (
            <Reveal key={item.title} delay={index * 70} className="check">
              <span className="check-mark"><svg viewBox="0 0 16 16" fill="none"><path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section arc-section" id="fees" aria-labelledby="fees-title">
        <div className="arc" aria-hidden="true" />
        <SectionHead badge="Transparent fees" title={<span id="fees-title">One flat fee, three clear shares.</span>}>
          Every swap pays 1% of gross swap output. The split is fixed by the protocol.
        </SectionHead>
        <div className="grid-3">
          {fees.map((fee, index) => (
            <Reveal key={fee.name} delay={index * 100} className={`card fee-card${fee.featured ? ' is-featured' : ''}`}>
              <div className="card-spot" data-spotlight>
                <div className="fee-top"><h3>{fee.name}</h3>{fee.featured ? <span className="badge badge-sm">Largest LP share</span> : null}</div>
                <p className="muted">{fee.text}</p>
                <div className="fee-price"><span data-count={fee.value} data-decimals="1" data-suffix="%">{fee.value.toFixed(1)}%</span><small>of gross output</small></div>
                <ul>{fee.items.map((item) => <li key={item}><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>{item}</li>)}</ul>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="stats-title">
        <Reveal className="stats-head"><h2 id="stats-title">Open markets, transparent accounting, privacy that is verified before it is enabled.</h2></Reveal>
        <div className="stats">
          {stats.map((stat, index) => (
            <Reveal key={stat.label} delay={index * 80} className="stat">
              <strong data-count={stat.value} data-decimals={stat.decimals} data-suffix={stat.suffix}>{stat.value.toFixed(stat.decimals)}{stat.suffix}</strong>
              <span>{stat.label}</span>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" id="faq" aria-labelledby="faq-title">
        <SectionHead badge="FAQ" title={<span id="faq-title">Got questions? Straight answers.</span>} />
        <Reveal className="faq">
          {faqs.map((item, index) => {
            const open = openFaq === index;
            return (
              <div className={`faq-item${open ? ' is-open' : ''}`} key={item.q}>
                <button type="button" aria-expanded={open} aria-controls={`faq-${index}`} onClick={() => setOpenFaq(open ? -1 : index)} data-testid={`button-faq-${index}`}>
                  <span>{item.q}</span><i aria-hidden="true" />
                </button>
                <div className="faq-panel" id={`faq-${index}`} role="region"><div><p>{item.a}</p></div></div>
              </div>
            );
          })}
        </Reveal>
      </section>

      <section className="section cta" aria-labelledby="cta-title">
        <Reveal className="cta-panel">
          <div className="cta-glow" aria-hidden="true" />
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
