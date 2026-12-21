import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { changelog } from '../lib/changelog';
import chainRegistry from '../lib/chains.json';
import { listIndexedMarkets, type IndexedMarket } from '../lib/vault/api';
import './changelog.css';

const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const chainName = (id: number) => (chainRegistry as { chainId: number; name: string }[]).find((c) => c.chainId === id)?.name ?? `Chain ${id}`;
const when = (sec: number) => new Date(sec * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function ChangelogPage() {
  const [pools, setPools] = useState<IndexedMarket[]>([]);
  useEffect(() => { document.title = 'Changelog'; }, []);
  useEffect(() => { listIndexedMarkets().then((m) => setPools([...m].sort((a, b) => b.createdAt - a.createdAt).slice(0, 30))).catch(() => undefined); }, []);
  return (
    <main className="cl">
      <header className="cl-nav">
        <Link href="/" className="cl-brand"><img src="/nullpools-logo.png" alt="" width={26} height={26} />Nullpools</Link>
        <nav aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/app">App</Link>
          <Link href="/app#feed">Feed</Link>
          <span className="cl-current">Changelog</span>
        </nav>
      </header>
      <div className="cl-shell">
        <h1>Changelog</h1>
        <p className="cl-lede">Changes to the contracts, the ledger, the relayer and the order flow, with the date and the public code behind each one.</p>
        <p className="cl-lede"><em>contract not audited yet, try with small amounts first</em></p>
        <p className="cl-feed"><a href="/changelog.atom">Atom feed</a> · <a href="https://github.com/nullpoolscom" target="_blank" rel="noreferrer">GitHub</a></p>
        <div className="cl-list">
          {changelog.map((e) => (
            <article key={`${e.date}-${e.title}`} className="cl-entry">
              <time dateTime={e.date}>{fmt(e.date)}</time>
              <div>
                <h2>{e.title}</h2>
                <p>{e.summary}</p>
                <ul>{e.items.map((i) => <li key={i}>{i}</li>)}</ul>
                <a className="cl-src" href={e.source.href} target="_blank" rel="noreferrer">Code: {e.source.label}</a>
              </div>
            </article>
          ))}
        </div>
        {pools.length > 0 && (
          <section className="cl-entry" aria-label="Latest pools">
            <time>Live</time>
            <div>
              <h2>Latest pools</h2>
              <p>Pools anyone has created, on any chain, read from the pool index. This list updates by itself.</p>
              <ul>{pools.map((m) => <li key={`${m.chainId}-${m.poolId}`}>{m.symbol0}/{m.symbol1} on {chainName(m.chainId)}, {when(m.createdAt)}</li>)}</ul>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
