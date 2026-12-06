import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, Switch } from 'wouter';
import type { IconType } from 'react-icons';
import { SiApple, SiBitcoin, SiEthereum, SiNvidia, SiTesla } from 'react-icons/si';
import NetworkGate, { NetworkUnavailablePage } from './pages/NetworkGate';
import { comingSoonNetworks, networkRegistry } from './lib/networkRegistry';

const ExchangeRoute = lazy(() => import('./pages/ExchangeRoute'));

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

function Arrow() {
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

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [desktopLayerDetails, setDesktopLayerDetails] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1101px)');
    const update = () => setDesktopLayerDetails(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="site-shell">
      <header className="topbar">
        <div className="container nav-wrap">
          <a className="brand" href="#top" aria-label="Nullpools home" onClick={closeMenu} data-testid="link-brand-home">
            <img className="nullpools-logo" src="/nullpools-logo.png" alt="" aria-hidden="true" width="25" height="25" />
            <span>NULLPOOLS</span>
          </a>
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
            data-testid="button-menu-toggle"
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
          <nav id="primary-navigation" className={`nav-links${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            <a href="#architecture" onClick={closeMenu} data-testid="link-nav-architecture">Architecture</a>
            <a href="#flow" onClick={closeMenu} data-testid="link-nav-flow">Protocol flow</a>
            <a href="#markets" onClick={closeMenu} data-testid="link-nav-markets">Explore markets</a>
            <a href={hookDocs} target="_blank" rel="noreferrer" onClick={closeMenu} data-testid="link-nav-hooks-docs">Uniswap v4 Hooks <Arrow /></a>
            <a className="nav-cta" href="/exchange" onClick={closeMenu} data-testid="link-nav-explore">Create a pool <Arrow /></a>
          </nav>
        </div>
      </header>

      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero-grid" aria-hidden="true" />
        <div className="container hero-inner">
          <div className="hero-copy">
            <h1 id="hero-title" className="display">Privacy Pools for <span>Compatible Token Pairs</span></h1>
            <p className="hero-sub">Privacy pools for any compatible token pair. Powered by Starknet shielded accounts, EVM and Solana connectivity, programmable execution, community liquidity, and cross-source routing.</p>
            <p className="hero-sub">Supported networks, assets, and shielded settlement depend on verified integrations. Cross-chain private swaps are not live end to end; unavailable execution paths remain disabled.</p>
            <div className="hero-actions">
              <a className="button" href="/exchange" data-testid="link-hero-markets">Create a Pool <Arrow /></a>
              <a className="button button-quiet" href="/exchange" data-testid="link-hero-architecture">Explore Markets <Arrow /></a>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <svg className="hero-illustration" viewBox="0 0 520 520" fill="none">
              <circle cx="260" cy="260" r="216" stroke="currentColor" strokeOpacity=".17" />
              <circle cx="260" cy="260" r="174" stroke="currentColor" strokeOpacity=".26" strokeDasharray="2 8" />
              <ellipse cx="260" cy="260" rx="186" ry="86" transform="rotate(-36 260 260)" stroke="currentColor" strokeOpacity=".6" />
              <ellipse cx="260" cy="260" rx="186" ry="86" transform="rotate(36 260 260)" stroke="currentColor" strokeOpacity=".38" />
              <ellipse cx="260" cy="260" rx="92" ry="186" transform="rotate(15 260 260)" stroke="currentColor" strokeOpacity=".3" />
              <circle cx="260" cy="260" r="57" fill="#111315" stroke="currentColor" strokeOpacity=".8" />
              <circle cx="260" cy="260" r="37" stroke="currentColor" strokeOpacity=".5" />
              <path d="M245 260h30m-15-15v30" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="115" cy="164" r="4" fill="currentColor" /><circle cx="390" cy="333" r="3" fill="currentColor" /><circle cx="238" cy="73" r="3" fill="currentColor" />
              <path d="M89 359h84m184-195h75M274 419h106" stroke="currentColor" strokeOpacity=".28" />
              <circle cx="89" cy="359" r="3" fill="currentColor" fillOpacity=".7" /><circle cx="432" cy="164" r="3" fill="currentColor" fillOpacity=".7" /><circle cx="380" cy="419" r="3" fill="currentColor" fillOpacity=".7" />
            </svg>
          </div>
        </div>
      </section>

      <section className="community-pools-section" aria-labelledby="community-pools-title">
        <div className="container community-pools-heading">
          <h2 id="community-pools-title" className="display">Compatible Token Pairs</h2>
          <p className="community-pools-subtitle">Any compatible token pair can become a community-created market, including crypto assets and supported tokenized assets where permitted.</p>
        </div>
        <div className="ticker-stack">
          {tickerRows.map((row) => <TickerRow key={row.direction} {...row} />)}
        </div>
      </section>

      <section className="section architecture" id="architecture" aria-labelledby="architecture-title">
        <div className="container">
          <div className="architecture-intro">
            <div className="architecture-title-block">
              <h2 id="architecture-title" className="display">Create Privacy Pools for Any Market.</h2>
              <p>Create pools for compatible token pairs and combine programmable execution, community-driven liquidity, and supported external routes. STRK20 private-note settlement is planned but not live.</p>
            </div>
            <a className="architecture-explore" href="#architecture">Explore the architecture <Arrow /></a>
          </div>
          <div className="arch-flow" aria-label="Six stages from pool creation through onchain settlement">
            <article className="arch-stage arch-stage-creation">
              <h3>Permissionless<br />Pool Creation</h3>
              <p className="arch-subtitle">Compatible pairs, open to create.</p>
              <div className="arch-illustration arch-token-visual" aria-hidden="true">
                <span className="arch-token-disc">A</span><i /><span className="arch-token-disc arch-token-disc-alt">B</span>
              </div>
              <ul><li>Token A / Token B configuration</li><li>Unique pool identity &amp; onchain registry</li><li>Creator ownership and pool settings</li></ul>
              <a className="arch-action" href="/exchange">Create a Pool <Arrow /></a>
            </article>
            <span className="arch-connector" aria-hidden="true"><i /></span>
            <article className="arch-stage">
              <h3>Programmable<br />Execution</h3>
              <p className="arch-subtitle">Custom logic at the pool level.</p>
              <div className="arch-illustration arch-layer-stack" aria-hidden="true"><span>&lt;/&gt;</span><i /><i /></div>
              <ul><li>Programmable pool behavior</li><li>Custom execution rules</li><li>1% of gross swap output: 0.5% creator, 0.3% LPs, 0.2% treasury</li></ul>
              <a className="arch-action" href={hookDocs} target="_blank" rel="noreferrer">Hook Configuration <Arrow /></a>
            </article>
            <span className="arch-connector" aria-hidden="true"><i /></span>
            <article className="arch-stage">
              <h3>Multiple Independent<br />LPs</h3>
              <p className="arch-subtitle">Liquidity stays in its owners’ hands.</p>
              <div className="arch-illustration arch-provider-visual" aria-hidden="true"><span /><span /><span /></div>
              <ul><li>Original pool creator</li><li>Multiple independent LPs</li><li>Individual positions, withdrawals &amp; proportional fees</li></ul>
              <a className="arch-action" href="/exchange">Manage Liquidity <Arrow /></a>
            </article>
            <span className="arch-connector arch-connector-branch" aria-hidden="true"><i /></span>
            <article className="arch-stage arch-stage-routing">
              <h3>Best Execution<br />Across Sources</h3>
              <p className="arch-subtitle">Compare eligible sources; choose an executable route.</p>
              <div className="route-diagram" aria-label="Supported liquidity sources connect to route selection">
                <div className="route-sources">
                  <div className="route-source"><span className="route-symbol route-symbol-pool"><ArchitectureGlyph type="pool" /></span><span><b>Nullpools Pools</b><small>Internal liquidity</small></span></div>
                  <div className="route-source"><span className="route-symbol route-symbol-kyber">K</span><span><b>KyberSwap</b><small>External, when supported</small></span></div>
                  <div className="route-source"><span className="route-symbol route-symbol-matcha">M</span><span><b>Matcha</b><small>External, when supported</small></span></div>
                </div>
                <svg className="route-lines" viewBox="0 0 42 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20H17Q23 20 23 29V60H42M0 60H42M0 100H17Q23 100 23 91V60" /></svg>
                <div className="route-selection"><span className="route-swap-mark">↔</span><span><b>Route Selection</b><small>Compare valid quotes<br />and execute a supported route</small></span></div>
              </div>
              <p className="route-note">Availability and route support depend on the selected pair and transaction.</p>
              <a className="arch-action" href="/exchange">Routing Details <Arrow /></a>
            </article>
            <span className="arch-connector" aria-hidden="true"><i /></span>
            <article className="arch-stage">
              <h3>Shielded<br />Settlement</h3>
              <p className="arch-subtitle">STRK20 private notes are the target; integration is not live.</p>
              <div className="arch-illustration arch-shield-visual"><ArchitectureGlyph type="privacy" /></div>
              <ul><li>Backed NullToken representations</li><li>STRK20 private notes and screening</li><li>Proof and nullifier validation through the supported STRK20 flow</li></ul>
              <a className="arch-action" href="/exchange">Privacy Design <Arrow /></a>
            </article>
            <span className="arch-connector" aria-hidden="true"><i /></span>
            <article className="arch-stage">
              <h3>Verifiable Onchain<br />Finality</h3>
              <p className="arch-subtitle">Completion requires verified chain settlement and STRK20 credit.</p>
              <div className="arch-illustration arch-settlement-visual"><ArchitectureGlyph type="settlement" /></div>
              <ul><li>Authenticated, replay-protected messages</li><li>Backed output and confirmed private-note credit</li><li>1% of gross swap output: 0.5% creator, 0.3% LPs, 0.2% treasury</li><li>End-to-end settlement is not yet deployed</li></ul>
              <a className="arch-action" href="/exchange">Settlement Flow <Arrow /></a>
            </article>
          </div>
          <div className="arch-layers" aria-label="Technical layers">
            <details className="arch-layer-panel" open={desktopLayerDetails}>
              <summary><span className="layer-icon"><ArchitectureGlyph type="pool" /></span><span><b>Market Layer</b><small>Permissionless markets with programmable execution</small></span><span className="layer-expand">+</span></summary>
              <div className="layer-items"><span>Privacy Pool Creation</span><span>Uniswap v4 Hooks</span><span>Community Liquidity</span><span>Onchain Registry</span></div>
            </details>
            <details className="arch-layer-panel" open={desktopLayerDetails}>
              <summary><span className="layer-icon"><ArchitectureGlyph type="liquidity" /></span><span><b>Routing Layer</b><small>Integrated liquidity for best execution</small></span><span className="layer-expand">+</span></summary>
              <div className="layer-items"><span>Nullpools Pools</span><span>KyberSwap, when supported</span><span>Matcha, when supported</span><span>Best Route Execution</span></div>
            </details>
            <details className="arch-layer-panel" open={desktopLayerDetails}>
              <summary><span className="layer-icon"><ArchitectureGlyph type="privacy" /></span><span><b>Privacy Layer</b><small>STRK20 integration planned; not yet connected</small></span><span className="layer-expand">+</span></summary>
              <div className="layer-items"><span>STRK20 Private Notes</span><span>Screened Credits</span><span>Proof Validation</span><span>Nullifiers</span></div>
            </details>
          </div>
        </div>
      </section>

      <section className="section steps-section" id="flow" aria-labelledby="flow-title">
        <div className="container">
          <div className="section-head">
            <h2 id="flow-title" className="display">Create. Aggregate. Swap. Shield. Prove. Settle.</h2>
            <p>Permissionless markets provide the foundation. Hooks enable programmable execution. Aggregation connects eligible liquidity sources. Zero-knowledge settlement adds a distinct privacy layer.</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <span className="step-icon" aria-hidden="true"><StepIcon type="create" /></span>
              <h3>Create a pool</h3>
              <p>Create a pool for a compatible token pair and make it discoverable through the Nullpools Swap interface. Search by pool address or token contract to find matching markets and their available liquidity.</p>
            </article>
            <article className="step-card">
              <span className="step-icon" aria-hidden="true"><StepIcon type="swap" /></span>
              <h3>Aggregate liquidity</h3>
              <p>An integrated liquidity aggregator evaluates eligible pool liquidity and supported external liquidity sources to find available swap routes.</p>
            </article>
            <article className="step-card">
              <span className="step-icon" aria-hidden="true"><StepIcon type="shield" /></span>
              <h3>Swap and shield</h3>
              <p>The STRK20 proof-backed callback and Starknet-to-Robinhood request path are implemented in code. Mainnet trading remains disabled until the deployed pool/OApp configuration, return settlement, and private-credit lifecycle pass end-to-end verification.</p>
            </article>
            <article className="step-card">
              <span className="step-icon" aria-hidden="true"><StepIcon type="unshield" /></span>
              <h3>Prove and settle</h3>
              <p>The target flow uses STRK20 notes, proofs, nullifiers, and screening. This application does not yet integrate those services for swap settlement or withdrawals.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="markets-section" id="markets" aria-labelledby="markets-title">
        <div className="container markets-layout">
          <div className="market-intro">
            <h2 id="markets-title" className="display">Built for the Open Asset Economy</h2>
              <p>Create markets without traditional listing gates and compare supported routes. The planned privacy-preserving settlement path depends on verified Robinhood-to-Starknet and STRK20 integrations that are not live yet.</p>
          </div>
          <div>
            <div className="market-list" aria-label="Nullpools market capabilities">
              <div className="market-row" data-testid="market-token-pairs">
                <div className="market-pair"><span className="token-pair" aria-hidden="true"><span className="token-orb"><MarketGlyph /></span><span className="token-orb"><MarketGlyph /></span></span> Permissionless pool creation</div>
              </div>
              <div className="market-row" data-testid="market-community-pools">
                <div className="market-pair"><span className="token-pair" aria-hidden="true"><span className="token-orb"><MarketGlyph /></span><span className="token-orb"><MarketGlyph /></span></span> Community-owned liquidity</div>
              </div>
              <div className="market-row" data-testid="market-shielded-settlement">
                <div className="market-pair"><span className="token-pair" aria-hidden="true"><span className="token-orb"><MarketGlyph /></span><span className="token-orb"><MarketGlyph /></span></span> Integrated routing; STRK20 settlement planned</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="features" aria-labelledby="features-title">
        <div className="container">
          <div className="feature-top">
            <div>
              <h2 id="features-title" className="display">Liquidity Across Markets</h2>
            </div>
            <p>An integrated liquidity aggregator evaluates eligible pool liquidity and supported external liquidity sources to find available swap routes. When a pool cannot satisfy a trade on its own, routing can seek alternative execution paths compatible with the transaction’s settlement requirements.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card">
              <span className="feature-symbol" aria-hidden="true"><StepIcon type="create" /></span>
              <h3>Integrated aggregator routing</h3>
              <p>Pool and supported external liquidity sources can be compared for execution. Cross-chain STRK20 settlement is still under integration.</p>
            </article>
            <article className="feature-card">
              <span className="feature-symbol" aria-hidden="true"><StepIcon type="swap" /></span>
              <h3>Community-Driven Liquidity</h3>
              <p>Every pool can support multiple independent liquidity providers. Creators and LPs manage their own positions, withdraw only liquidity they own, and receive their applicable share of fees according to the pool’s onchain accounting.</p>
            </article>
            <article className="feature-card">
              <span className="feature-symbol" aria-hidden="true"><StepIcon type="shield" /></span>
              <h3>A Separate Privacy Layer</h3>
              <p>The Robinhood wallet and STRK20 account are distinct and explicitly mapped. The authenticated settlement message includes the mapped Starknet recipient; the public NullToken mint and shield transaction are visible. STRK20 privacy starts only after the private note is confirmed, and this integration is not live yet.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="cta-section" id="docs" aria-labelledby="cta-title">
        <div className="container">
          <div className="cta-panel">
            <div className="cta-copy">
              <h2 id="cta-title" className="display">THE PRIVACY POOL FACTORY</h2>
              <p>Explore permissionless markets, Uniswap v4 Hooks, and liquidity aggregation. STRK20 settlement is planned; cross-chain private swaps are not available yet.</p>
            </div>
            <div className="cta-actions">
              <a className="button" href={hookDocs} target="_blank" rel="noreferrer" data-testid="link-cta-hooks-docs">READ DOCUMENTATION <Arrow /></a>
              <a className="button button-quiet" href="#architecture" data-testid="link-cta-architecture">EXPLORE THE ARCHITECTURE <Arrow /></a>
            </div>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="container footer-main">
          <a className="brand footer-brand" href="#top" aria-label="Nullpools home" data-testid="link-footer-home">
            <img className="nullpools-logo" src="/nullpools-logo.png" alt="" aria-hidden="true" width="25" height="25" /><span>NULLPOOLS</span>
          </a>
          <nav className="footer-links" aria-label="Footer navigation">
            <a href="#architecture" data-testid="link-footer-architecture">Architecture</a>
            <a href="#flow" data-testid="link-footer-flow">Protocol flow</a>
            <a href="#markets" data-testid="link-footer-markets">Explore markets</a>
            <a href={hookDocs} target="_blank" rel="noreferrer" data-testid="link-footer-hooks-docs">Uniswap v4 Hooks <Arrow /></a>
          </nav>
        </div>
        <div className="container footer-bottom">
          <p>CREATE → AGGREGATE → SWAP → SHIELD → PROVE → SETTLE</p>
          <span>Permissionless markets. Shielded settlement.</span>
        </div>
      </footer>
    </main>
  );
}

function NotFound() {
  return (
    <main className="site-shell" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div>
        <h1 className="display">This route is not in the map.</h1>
        <a className="button" href="/">Return to Nullpools</a>
      </div>
    </main>
  );
}

function App() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/exchange">
        <NetworkGate networks={networkRegistry} />
      </Route>
      <Route path="/exchange/robinhood">
        <Suspense fallback={<main className="site-shell" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Loading exchange…</main>}>
          <ExchangeRoute />
        </Suspense>
      </Route>
      {comingSoonNetworks.map((network) => (
        <Route path={network.destination} key={network.id}>
          <NetworkUnavailablePage network={network} />
        </Route>
      ))}
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
