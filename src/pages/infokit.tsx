import { useEffect, type ReactNode } from 'react';
import { useScrollEffects } from '@/hooks/use-scroll-effects';
import { Footer, HeroScene, Navbar, Reveal } from './LandingPage';
import './landing.css';
import './relayer-page.css';
import './info-page.css';

export function PageShell({ title, children }: { title: string; children: ReactNode }) {
  useScrollEffects();
  useEffect(() => {
    document.documentElement.classList.add('theme-landing');
    const prev = document.title;
    document.title = title;
    window.scrollTo(0, 0);
    return () => { document.documentElement.classList.remove('theme-landing'); document.title = prev; };
  }, [title]);
  return (
    <main className="landing rp" id="top">
      <div className="progress-bar" aria-hidden="true" />
      <Navbar home="/" />
      {children}
      <Footer home="/" />
    </main>
  );
}

export function PageHero({ id, line1, line2, text, actions, children }: { id: string; line1: string; line2: string; text: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section className="rp-hero" aria-labelledby={id}>
      <HeroScene cards={false} />
      <div className="rp-hero-copy">
        <Reveal delay={100}><h1 id={id}>{line1} <span className="hero-line2">{line2}</span></h1></Reveal>
        <Reveal delay={220}><p>{text}</p></Reveal>
        {actions ? <Reveal delay={340} className="hero-actions">{actions}</Reveal> : null}
      </div>
      {children}
    </section>
  );
}

export function Window({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rp-window">
      <div className="rp-window-bar"><i /><i /><i /><span>{title}</span></div>
      <pre>{children}</pre>
    </div>
  );
}

export function FlowNode({ label, sub, hot, children }: { label: string; sub: string; hot?: boolean; children: ReactNode }) {
  return (
    <div className={`rp-node${hot ? ' is-hot' : ''}`}>
      <span className="rp-node-ico">{children}</span>
      <b>{label}</b>
      <small>{sub}</small>
    </div>
  );
}

export function FlowLink() {
  return <span className="rp-link" aria-hidden="true"><i /></span>;
}

export function Chip({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'orange' | 'grey' }) {
  return <span className={`ip-chip is-${tone}`}>{children}</span>;
}

export function Split({ n, title, children, visual, flip }: { n: string; title: string; children: ReactNode; visual: ReactNode; flip?: boolean }) {
  return (
    <div className={`ip-split${flip ? ' is-flip' : ''}`}>
      <Reveal className="ip-split-text">
        <span className="ip-n">{n}</span>
        <h3>{title}</h3>
        {children}
      </Reveal>
      <Reveal delay={120} className="ip-split-visual">{visual}</Reveal>
    </div>
  );
}

export function CtaSection({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <section className="section cta" aria-labelledby={id}>
      <Reveal className="section-head"><h2><span id={id}>{title}</span></h2><p>{text}</p></Reveal>
      <Reveal className="hero-actions">{children}</Reveal>
    </section>
  );
}
