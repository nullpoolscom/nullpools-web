import { useEffect, useRef, useState } from 'react';
import './shadowgate.css';

const GLYPHS = '01<>/\\|=+*#%&$';
const LINES = ['Post-quantum ML-DSA account', 'Shared pool, no owner', 'Orders on a public Starknet ledger'];
const SEEN_KEY = 'np-gate-at';
const COOLDOWN_MS = 10 * 60 * 1000;

export function shouldShowGate(): boolean {
  try {
    const at = Number(sessionStorage.getItem(SEEN_KEY) ?? 0);
    return !at || Date.now() - at > COOLDOWN_MS;
  } catch {
    return true;
  }
}

function useDecode(target: string, start: number, duration: number): string {
  const [text, setText] = useState(() => target.replace(/\S/g, ' '));
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now() + start;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duration));
      const fixed = Math.floor(p * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        const ch = target[i];
        if (ch === ' ') out += ' ';
        else if (now < t0) out += ' ';
        else if (i < fixed) out += ch;
        else out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      setText(out);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, start, duration]);
  return text;
}

function Decode({ text, start, duration, className }: { text: string; start: number; duration: number; className?: string }) {
  const out = useDecode(text, start, duration);
  return <span className={className} aria-label={text}>{out}</span>;
}

/** Full-screen "entering the shadow pool" intro. Calls onDone once it has faded out. */
export default function ShadowGate({ onDone }: { onDone: () => void }) {
  const reduce = useRef(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    try { sessionStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    const hold = reduce.current ? 350 : 3000;
    const a = window.setTimeout(() => setLeaving(true), hold);
    const b = window.setTimeout(onDone, hold + (reduce.current ? 50 : 800));
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [onDone]);

  if (reduce.current) return <div className={`gate gate-reduced${leaving ? ' is-leaving' : ''}`} aria-hidden="true" />;

  return (
    <div className={`gate${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <div className="gate-glow gate-glow-g" aria-hidden="true" />
      <div className="gate-glow gate-glow-o" aria-hidden="true" />
      <div className="gate-dots" aria-hidden="true" />
      <div className="gate-copy">
        <h1 className="gate-title"><Decode text="Entering the shadow pools" start={150} duration={1100} /></h1>
        <ul className="gate-lines">
          {LINES.map((l, i) => (
            <li key={l} style={{ animationDelay: `${0.9 + i * 0.35}s` }}>{i === LINES.length - 1 && <img className="gate-mark" src="/chains/starknet.svg" alt="" width={13} height={13} />}<Decode text={l} start={900 + i * 350} duration={700} /></li>
          ))}
        </ul>
        <div className="gate-bar" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
