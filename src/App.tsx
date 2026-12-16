import { lazy, Suspense } from 'react';
import { Redirect, Route, Switch } from 'wouter';

import LandingPage from './pages/LandingPage';
import './pages/notfound.css';

const AppRoute = lazy(() => import('./pages/AppRoute'));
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
      <Route path="/app">
        <Suspense fallback={<main className="route-loading">Loading Nullpools…</main>}>
          <AppRoute />
        </Suspense>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
