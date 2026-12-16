import { useMemo, useState } from 'react';

/** What the user is about to sign, shown in the sidebar before the key is used. */
export interface SignRequest {
  title: string;
  lines: ReadonlyArray<readonly [string, string]>;
  via: 'feed' | 'ledger' | 'self';
  run: () => void;
}

const VIA: Record<SignRequest['via'], string> = {
  feed: 'Sent to the relayer feed',
  ledger: 'Posted to the Starknet ledger',
  self: 'Executed from your own wallet',
};

export function KeyFlow({ accountId }: { accountId?: string | null }) {
  return (
    <ol className="ex-flow" aria-label="How your recovery words become your account">
      <li><b>24 words</b><span>Only you have them</span></li>
      <li><b>ML-DSA key</b><span>Made in this browser, never sent</span></li>
      <li><b>Account ID</b><span>{accountId ? `${accountId.slice(0, 10)}…${accountId.slice(-6)}` : 'Your address in the vault'}</span></li>
    </ol>
  );
}

export function SignRequestCard({ account, req, onCancel, onConfirm }: { account: string; req: SignRequest; onCancel: () => void; onConfirm: () => void }) {
  return (
    <section className="ex-card ex-sign" aria-labelledby="sign-title">
      <h2 id="sign-title">{req.title}</h2>
      <p className="ex-note">Your shadow account signs this inside the browser. No wallet pop-up will show it, so check it here.</p>
      <dl className="ex-sum">
        {req.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        <div><dt>Signed by</dt><dd>{account.slice(0, 8)}…{account.slice(-6)}</dd></div>
        <div><dt>Then</dt><dd>{VIA[req.via]}</dd></div>
      </dl>
      <p className="ex-note">The destination, amounts and relayer fee are locked into the signature. A relayer cannot change them.</p>
      <div className="ex-actions">
        <button className="ex-btn ex-primary" type="button" onClick={onConfirm}>Sign</button>
        <button className="ex-btn" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}

/** Asks for three random words from the backup, so "I wrote them down" has to be true. */
export function useWordCheck(words: string) {
  const picks = useMemo(() => {
    const idx = new Set<number>();
    const buf = new Uint32Array(8);
    crypto.getRandomValues(buf);
    for (const n of buf) { if (idx.size < 3) idx.add(n % 24); }
    let i = 0;
    while (idx.size < 3) idx.add(i++);
    return [...idx].sort((a, b) => a - b);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words]);
  const [typed, setTyped] = useState<string[]>(['', '', '']);
  const list = words.split(' ');
  const ok = picks.every((p, i) => (typed[i] ?? '').trim().toLowerCase() === list[p]);
  return { picks, typed, setTyped, ok };
}

export function Spin() {
  return <span className="ex-spin" aria-hidden="true" />;
}
