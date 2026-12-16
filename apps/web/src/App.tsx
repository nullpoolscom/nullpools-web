import { lazy, Suspense, useCallback, useState } from 'react';
import { Redirect, Route, Switch } from 'wouter';

import LandingPage from './pages/LandingPage';
import ShadowGate, { shouldShowGate } from './pages/ShadowGate';
import './pages/notfound.css';

const DocsPage = lazy(() => import('./pages/docs/DocsPage'));
const AppRoute = lazy(() => import('./pages/AppRoute'));
const BecomeRelayerPage = lazy(() => import('./pages/BecomeRelayerPage'));
const ArchitecturePage = lazy(() => import('./pages/ArchitecturePage'));
const ProtocolFlowPage = lazy(() => import('./pages/ProtocolFlowPage'));
const FeesPage = lazy(() => import('./pages/FeesPage'));
const ChangelogPage = lazy(() => import('./pages/ChangelogPage'));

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

function AppEntry() {
  const [gate, setGate] = useState(shouldShowGate);
  const done = useCallback(() => setGate(false), []);
  return (
    <>
      <Suspense fallback={<main className="route-loading" />}>
        <AppRoute />
      </Suspense>
      {gate && <ShadowGate onDone={done} />}
    </>
  );
}

function App() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/relayer"><Redirect to="/app#network" replace /></Route>
      <Route path="/exchange"><Redirect to="/app" replace /></Route>
      <Route path="/changelog">
        <Suspense fallback={<main className="route-loading">Loading changelog…</main>}>
          <ChangelogPage />
        </Suspense>
      </Route>
      <Route path="/architecture">
        <Suspense fallback={<main className="route-loading" />}>
          <ArchitecturePage />
        </Suspense>
      </Route>
      <Route path="/protocol-flow">
        <Suspense fallback={<main className="route-loading" />}>
          <ProtocolFlowPage />
        </Suspense>
      </Route>
      <Route path="/fees">
        <Suspense fallback={<main className="route-loading" />}>
          <FeesPage />
        </Suspense>
      </Route>
      <Route path="/become-relayer">
        <Suspense fallback={<main className="route-loading" />}>
          <BecomeRelayerPage />
        </Suspense>
      </Route>
      <Route path="/docs"><Redirect to="/docs/introduction" replace /></Route>
      <Route path="/docs/:slug">
        {(p) => <Suspense fallback={<main className="route-loading" />}><DocsPage slug={p.slug} /></Suspense>}
      </Route>
      <Route path="/app">
        <AppEntry />
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
