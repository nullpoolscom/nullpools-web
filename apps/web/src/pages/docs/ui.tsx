import type { ReactNode } from 'react';
import { Link } from 'wouter';

/** Small building blocks so every docs page reads the same. */
export const P = ({ children }: { children: ReactNode }) => <p>{children}</p>;
export const H2 = ({ children, id }: { children: ReactNode; id?: string }) => <h2 id={id}>{children}</h2>;
export const H3 = ({ children }: { children: ReactNode }) => <h3>{children}</h3>;
export const UL = ({ children }: { children: ReactNode }) => <ul>{children}</ul>;
export const OL = ({ children }: { children: ReactNode }) => <ol>{children}</ol>;
export const Code = ({ children }: { children: ReactNode }) => <pre className="dx-pre"><code>{children}</code></pre>;
export const A = ({ to, children }: { to: string; children: ReactNode }) =>
  /^https?:/.test(to) ? <a href={to} target="_blank" rel="noreferrer">{children}</a> : <Link href={to}>{children}</Link>;

export function Callout({ kind = 'note', title, children }: { kind?: 'note' | 'warn' | 'good'; title?: string; children: ReactNode }) {
  return (
    <aside className={`dx-callout dx-${kind}`}>
      {title ? <strong>{title}</strong> : null}
      <div>{children}</div>
    </aside>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="dx-table">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Steps({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <ol className="dx-steps">
      {items.map((s) => <li key={s.title}><strong>{s.title}</strong><div>{s.body}</div></li>)}
    </ol>
  );
}

/** A plain two-column "does / does not" comparison for the privacy page. */
export function Split({ left, right }: { left: { title: string; items: string[] }; right: { title: string; items: string[] } }) {
  return (
    <div className="dx-split">
      {[left, right].map((c) => (
        <div key={c.title}><h4>{c.title}</h4><ul>{c.items.map((i) => <li key={i}>{i}</li>)}</ul></div>
      ))}
    </div>
  );
}
