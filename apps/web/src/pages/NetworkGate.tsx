import { Link } from 'wouter';
import type { IconType } from 'react-icons';
import { SiBinance, SiEthereum, SiRobinhood, SiSolana } from 'react-icons/si';
import type { GateNetworkItem, NetworkId } from '../lib/networkRegistry';
import './network-gate.css';

const networkIcons: Record<Exclude<NetworkId, 'base'>, IconType> = {
  robinhood: SiRobinhood,
  ethereum: SiEthereum,
  solana: SiSolana,
  bnb: SiBinance,
};

function NetworkLogo({ id }: { id: NetworkId }) {
  if (id === 'base') {
    return (
      <img
        className="network-gate-logo-image"
        src="https://www.base.org/favicon.ico"
        alt=""
        aria-hidden="true"
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    );
  }

  const Icon = networkIcons[id];
  return <Icon className="network-gate-logo-icon" aria-hidden="true" focusable="false" />;
}

export function NetworkGate({ networks }: { networks: readonly GateNetworkItem[] }) {
  return (
    <main className="network-gate">
      <div className="network-gate-grid" aria-hidden="true" />
      <header className="network-gate-header">
        <Link className="network-gate-brand" href="/" aria-label="Nullpools home">
          <img src="/nullpools-logo.png" alt="" width="30" height="30" />
          <span>NULLPOOLS</span>
        </Link>
      </header>

      <section className="network-gate-content" aria-labelledby="network-gate-title">
        <div className="network-gate-intro">
          <h1 id="network-gate-title">Choose a network.</h1>
          <p>Each network opens its own exchange context. Your activity stays with the network you choose.</p>
        </div>

        <nav className="network-gate-list" aria-label="Choose a network">
          {networks.slice(0, 5).map((network) => (
            <Link
              className={`network-gate-choice${network.status === 'coming-soon' ? ' is-coming-soon' : ''}`}
              href={network.destination}
              key={network.id}
              aria-label={`${network.name}${network.networkLabel ? `, ${network.networkLabel}` : ''}. ${network.statusLabel}. ${network.detail}. Destination ${network.destination}`}
              data-testid={`link-network-${network.id}`}
            >
              <span className={`network-gate-logo network-gate-logo-${network.id}`} aria-hidden="true" data-testid={`icon-network-${network.id}`}>
                <NetworkLogo id={network.id} />
              </span>
              <span className="network-gate-choice-main">
                <span className="network-gate-name" data-testid={`text-network-name-${network.id}`}>{network.name}</span>
                <span className="network-gate-detail" data-testid={`text-network-detail-${network.id}`}>{network.detail}</span>
              </span>
              <span className="network-gate-choice-meta">
                <span className="network-gate-status" data-testid={`status-network-${network.id}`}>
                  {network.statusLabel}
                </span>
                <span className="network-gate-destination">
                  <span className="network-gate-destination-value" data-testid={`text-network-destination-${network.id}`}>{network.destination}</span>
                </span>
              </span>
            </Link>
          ))}
        </nav>
      </section>

      <div className="network-gate-orbit" aria-hidden="true">
        <span />
        <span />
        <span />
        <i />
      </div>
    </main>
  );
}

export function NetworkUnavailablePage({ network }: { network: GateNetworkItem }) {
  return (
    <main className="network-gate network-gate-unavailable">
      <div className="network-gate-grid" aria-hidden="true" />
      <header className="network-gate-header">
        <Link className="network-gate-brand" href="/" aria-label="Nullpools home">
          <img src="/nullpools-logo.png" alt="" width="30" height="30" />
          <span>NULLPOOLS</span>
        </Link>
      </header>

      <section className="network-gate-content" aria-labelledby="network-unavailable-title">
        <div className="network-gate-intro">
          <h1 id="network-unavailable-title">{network.name}</h1>
          <p className="network-unavailable-status" data-testid={`status-network-${network.id}`}>
            {network.statusLabel}
          </p>
          <p>{network.detail}</p>
          <p>Wallet connections, approvals, deposits, trades, liquidity actions, Shield, and Unshield are disabled here.</p>
          <Link className="network-gate-back" href="/exchange" data-testid="link-back-to-network-gate">
            Back to networks
          </Link>
        </div>
      </section>
    </main>
  );
}

export default NetworkGate;
