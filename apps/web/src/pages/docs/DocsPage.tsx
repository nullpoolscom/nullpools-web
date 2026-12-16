import { useEffect, useRef, useState } from 'react';
import { Link, Redirect } from 'wouter';
import { DOC_GROUPS, ALL_DOCS, docIndex } from './nav';
import { BODIES } from './bodies';
import './docs.css';

/**
 * /docs/<slug>: the menu on the left and one page on the right. Both panes scroll on their own,
 * and the browser window itself does not scroll.
 */
export default function DocsPage({ slug }: { slug: string }) {
  const main = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const i = docIndex(slug);

  useEffect(() => {
    document.documentElement.classList.add('docs-lock');
    return () => document.documentElement.classList.remove('docs-lock');
  }, []);
  useEffect(() => {
    setOpen(false);
    main.current?.scrollTo({ top: 0 });
    const entry = ALL_DOCS[i];
    const prev = document.title;
    document.title = entry ? `${entry.title} · Nullpools docs` : 'Nullpools docs';
    return () => { document.title = prev; };
  }, [slug, i]);

  if (i < 0) return <Redirect to="/docs/introduction" replace />;
  const entry = ALL_DOCS[i]!;
  const Body = BODIES[slug]!;
  const prev = ALL_DOCS[i - 1];
  const next = ALL_DOCS[i + 1];

  return (
    <div className="dx" data-open={open}>
      <header className="dx-top">
        <button className="dx-menu-btn" type="button" aria-expanded={open} aria-controls="dx-menu" onClick={() => setOpen((v) => !v)}>Menu</button>
        <Link className="dx-brand" href="/"><img src="/nullpools-logo.png" alt="" width="24" height="24" />Nullpools<span>Docs</span></Link>
        <div className="dx-spacer" />
        <a className="dx-cta" href="/app">Open the app</a>
      </header>
      <div className="dx-body">
        <nav className="dx-side" id="dx-menu" aria-label="Documentation">
          {DOC_GROUPS.map((g) => (
            <div className="dx-group" key={g.title}>
              <h5>{g.title}</h5>
              {g.pages.map((p) => <Link key={p.slug} className="dx-link" href={`/docs/${p.slug}`} aria-current={p.slug === slug ? 'page' : undefined}>{p.title}</Link>)}
            </div>
          ))}
        </nav>
        <main className="dx-main" ref={main} id="dx-main">
          <article className="dx-article">
            <h1>{entry.title}</h1>
            <p className="dx-lede">{entry.summary}</p>
            <Body />
            <div className="dx-pager">
              {prev ? <Link href={`/docs/${prev.slug}`}><small>Previous</small>{prev.title}</Link> : <span className="dx-empty" />}
              {next ? <Link href={`/docs/${next.slug}`}><small>Next</small>{next.title}</Link> : <span className="dx-empty" />}
            </div>
          </article>
        </main>
      </div>
    </div>
  );
}
