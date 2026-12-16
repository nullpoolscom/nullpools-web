import { lazy, Suspense } from 'react';
import { Route, Switch } from 'wouter';
import NetworkGate, { NetworkUnavailablePage } from './pages/NetworkGate';
import { comingSoonNetworks, networkRegistry } from './lib/networkRegistry';

import LandingPage from './pages/LandingPage';
import './pages/notfound.css';

const ExchangeRoute = lazy(() => import('./pages/ExchangeRoute'));
const RelayerPage = lazy(() => import('./pages/RelayerPage'));

function NotFound() {
  return (
    <main className="notfound">
      <div className="notfound-glow" aria-hidden="true" />
      <span className="notfound-code">404</span>
      <h1>This route is not in the map.</h1>
      <p>The page you are looking for does not exist or has moved.</p>
      <a className="notfound-button" href="/">Return to Nullpools</a>
    </main>
  );
}

function App() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/relayer">
        <Suspense fallback={<main className="route-loading">Loading relayer…</main>}>
          <RelayerPage />
        </Suspense>
      </Route>
      <Route path="/exchange">
        <NetworkGate networks={networkRegistry} />
      </Route>
      <Route path="/exchange/robinhood">
        <Suspense fallback={<main className="route-loading">Loading exchange…</main>}>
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
