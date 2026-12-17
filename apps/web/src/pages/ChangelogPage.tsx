import { useEffect } from 'react';
import { Link } from 'wouter';
import { changelog } from '../lib/changelog';
import './changelog.css';

const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

export default function ChangelogPage() {
  useEffect(() => { document.title = 'Changelog'; }, []);
  return (
    <main className="cl">
      <header className="cl-nav">
        <Link href="/" className="cl-brand"><img src="/nullpools-logo.png" alt="" width={26} height={26} />Nullpools</Link>
        <nav aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/app">App</Link>
          <Link href="/app#network">Relayer</Link>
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
      </div>
    </main>
  );
}
