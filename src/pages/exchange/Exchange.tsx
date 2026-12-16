import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { activeEvmChains, starknetLedger, type EvmChainInfo } from '../../lib/evmChains';
import { shortHex } from '../../lib/vault/format';
import { useStarknetWallet } from '../../lib/starknet/ledgerWallet';
import { publicClientFor, useVaultView, type WalletLink } from './data';
import { BalancesPanel, DepositPanel, OrdersPanel, SwapPanel, WithdrawPanel } from './panels';
import { accountFromSeed } from '../../lib/mldsa/orders';
import { wordsToSeed } from '../../lib/vault/seedVault';
import { KeyFlow, OfflineGate, SignRequestCard, Spin, useOnline, useWordCheck, type SignRequest } from './sidebar';
import { useShadowAccount } from './useShadowAccount';
import './exchange.css';

const TABS = [
  ['balances', 'Balances', BalancesPanel],
  ['deposit', 'Deposit', DepositPanel],
  ['swap', 'Swap', SwapPanel],
  ['withdraw', 'Withdraw', WithdrawPanel],
  ['orders', 'Orders', OrdersPanel],
] as const;

const CHAIN_KEY = 'nullpools.exchange.chain';

function initialChain(): EvmChainInfo {
  try {
    const saved = Number(window.localStorage.getItem(CHAIN_KEY));
    return activeEvmChains.find((c) => c.chainId === saved) ?? activeEvmChains[0]!;
  } catch {
    return activeEvmChains[0]!;
  }
}

function AccountCard({ s, chain, accountId }: { s: ReturnType<typeof useShadowAccount>; chain: EvmChainInfo; accountId: string | null }) {
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [saved, setSaved] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [copied, setCopied] = useState(false);
  const [gate, setGate] = useState(false);
  const [created, setCreated] = useState(false);
  const online = useOnline();
  const reset = () => { setGate(false); setPass(''); setPass2(''); setSaved(false); setPhrase(''); setRestoring(false); };
  const mismatch = pass2.length > 0 && pass !== pass2;
  const check = useWordCheck(s.words ?? '');
  const previewId = useMemo(() => {
    try { return phrase.trim().split(/\s+/).length === 24 ? accountFromSeed(wordsToSeed(phrase)).accountId : null; } catch { return null; }
  }, [phrase]);

  if (s.phase === 'unlocked' && s.account) {
    return (
      <section className="ex-card" aria-labelledby="acct-title">
        <h2 id="acct-title">Shadow account</h2>
        <p className="ex-note">Unlocked in this tab. It locks itself after 15 quiet minutes.</p>
        {created && !online && <p className="ex-msg ex-conn off" role="status"><span className="ex-dot" aria-hidden="true" />Account created. You can turn your internet back on now.</p>}
        <div className="ex-id">
          <span>Account ID</span>
          <code>{accountId}</code>
          <button type="button" className="ex-link" onClick={async () => { await navigator.clipboard.writeText(accountId ?? ''); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
        <KeyFlow />
        <p className="ex-note">The same ID works on every chain. Deposits are credited to it, and only your ML-DSA key can move them.</p>
        <div className="ex-actions">
          <button className="ex-btn" type="button" onClick={s.lock}>Lock</button>
          <button className="ex-btn ex-danger" type="button" onClick={() => { if (window.confirm('Remove this account from this browser? You can only get it back with your 24 recovery words.')) { s.forget(); reset(); } }}>Remove from browser</button>
        </div>
      </section>
    );
  }

  if (s.phase === 'backup' && s.words) {
    const list = s.words.split(' ');
    return (
      <section className="ex-card" aria-labelledby="acct-title">
        <h2 id="acct-title">Write down your recovery words</h2>
        <p className="ex-note">These 24 words are your account. Anyone with them can move your funds, and nobody can recover them for you.</p>
        {online && <p className="ex-msg ex-conn on" role="status"><span className="ex-dot" aria-hidden="true" />You are online. It is safer to stay offline until your words are written down.</p>}
        <KeyFlow />
        <ol className="ex-words">{list.map((w, i) => <li key={i}><span>{i + 1}</span>{w}</li>)}</ol>
        <div className="ex-stack">
          <p className="ex-note">Check that you wrote them down: type these words.</p>
          <div className="ex-verify">{check.picks.map((p, i) => <label key={p} className="ex-field"><span>Word {p + 1}</span><input value={check.typed[i] ?? ''} onChange={(ev) => check.setTyped(check.typed.map((t, j) => (j === i ? ev.target.value : t)))} autoComplete="off" spellCheck={false} /></label>)}</div>
        </div>
        <label className="ex-check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I wrote them down somewhere safe</label>
        <label className="ex-field"><span>Passphrase for this browser</span><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="At least 8 characters" /></label>
        <label className="ex-field"><span>Repeat passphrase</span><input type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} /></label>
        {mismatch && <p className="ex-msg ex-bad">The passphrases do not match.</p>}
        {s.error && <p className="ex-msg ex-bad">{s.error}</p>}
        <div className="ex-actions">
          <button className="ex-btn ex-primary" type="button" disabled={!saved || !check.ok || pass.length < 8 || pass !== pass2 || s.busy} onClick={() => void s.confirmBackup(pass).then(() => { reset(); setCreated(true); })}>{s.busy ? <><Spin />Securing…</> : 'Create account'}</button>
          <button className="ex-btn" type="button" onClick={() => { s.cancelCreate(); reset(); }}>Cancel</button>
        </div>
      </section>
    );
  }

  if (s.phase === 'locked' && !restoring) {
    return (
      <section className="ex-card" aria-labelledby="acct-title">
        <h2 id="acct-title">Shadow account</h2>
        <p className="ex-note">An account is stored, encrypted, in this browser.</p>
        <form className="ex-stack" onSubmit={(e) => { e.preventDefault(); void s.unlock(pass).then(() => setPass('')); }}>
          <label className="ex-field"><span>Passphrase</span><input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          {s.error && <p className="ex-msg ex-bad">{s.error}</p>}
          <button className="ex-btn ex-primary" type="submit" disabled={!pass || s.busy}>{s.busy ? <><Spin />Unlocking…</> : 'Unlock'}</button>
        </form>
        <button type="button" className="ex-link" onClick={() => { s.setError(null); setRestoring(true); }}>Use recovery words instead</button>
      </section>
    );
  }

  if (gate && s.phase === 'none' && !restoring) {
    return <OfflineGate onGo={() => { setGate(false); s.startCreate(); }} onCancel={() => setGate(false)} />;
  }

  if (restoring || s.phase === 'none') {
    if (!restoring) {
      return (
        <section className="ex-card" aria-labelledby="acct-title">
          <h2 id="acct-title">Shadow account</h2>
          <p className="ex-note">Your trading identity inside the vault. It is a post-quantum ML-DSA key, separate from your wallet, so deposits and trades are not signed by the wallet that funded them.</p>
          <div className="ex-actions">
            <button className="ex-btn ex-primary" type="button" onClick={() => setGate(true)}>Create account</button>
            <button className="ex-btn" type="button" onClick={() => setRestoring(true)}>Restore from words</button>
          </div>
        </section>
      );
    }
    return (
      <section className="ex-card" aria-labelledby="acct-title">
        <h2 id="acct-title">Restore account</h2>
        <form className="ex-stack" onSubmit={(e) => { e.preventDefault(); void s.restore(phrase, pass).then(() => { reset(); }); }}>
          <label className="ex-field"><span>24 recovery words</span><textarea rows={4} value={phrase} onChange={(e) => setPhrase(e.target.value)} spellCheck={false} autoComplete="off" /></label>
          {previewId ? <div className="ex-id"><span>These words give this account. Check it is the one you expect.</span><code>{previewId}</code></div> : <KeyFlow />}
          <label className="ex-field"><span>New passphrase for this browser</span><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="At least 8 characters" /></label>
          {s.error && <p className="ex-msg ex-bad">{s.error}</p>}
          <div className="ex-actions">
            <button className="ex-btn ex-primary" type="submit" disabled={!phrase.trim() || pass.length < 8 || s.busy}>{s.busy ? <><Spin />Restoring…</> : 'Restore'}</button>
            <button className="ex-btn" type="button" onClick={() => { s.setError(null); reset(); }}>Back</button>
          </div>
        </form>
      </section>
    );
  }
  return null;
}

export default function Exchange({ link }: { link: WalletLink }) {
  const [chain, setChain] = useState<EvmChainInfo>(initialChain);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('balances');
  const stark = useStarknetWallet();
  const [request, setRequest] = useState<SignRequest | null>(null);
  const shadow = useShadowAccount();
  const view = useVaultView(chain, shadow.account?.accountId ?? null, link.address);
  const Panel = TABS.find((t) => t[0] === tab)![2];

  useEffect(() => { try { window.localStorage.setItem(CHAIN_KEY, String(chain.chainId)); } catch { /* ignore */ } }, [chain.chainId]);
  useEffect(() => { document.title = 'Exchange · Nullpools'; }, []);

  const rpcOk = Boolean(publicClientFor(chain));

  return (
    <main className="ex">
      <header className="ex-nav">
        <Link href="/" className="ex-brand"><img src="/nullpools-logo.png" alt="" width={26} height={26} />Nullpools</Link>
        <nav aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/relayer">Relayer</Link>
          <span className="ex-nav-current">Exchange</span>
        </nav>
      </header>

      <div className="ex-shell">

        {!chain.vault && <p className="ex-banner">The vault is not live on {chain.name} yet. You can create your account and look around; deposits and trades unlock once it is deployed.</p>}
        {chain.vault && !rpcOk && <p className="ex-banner">No public RPC is configured for {chain.name} yet.</p>}

        <div className="ex-grid">
          <aside className="ex-side">
            {request && shadow.account && <SignRequestCard account={shadow.account.accountId} req={request} onCancel={() => setRequest(null)} onConfirm={() => { const r = request; setRequest(null); r.run(); }} />}
            <AccountCard s={shadow} chain={chain} accountId={shadow.account?.accountId ?? null} />
            <section className="ex-card">
              <h2>Vault status</h2>
              <dl className="ex-sum">
                <div><dt>Chain</dt><dd>{chain.name}</dd></div>
                <div><dt>Vault</dt><dd>{chain.vault ? shortHex(chain.vault) : 'Not deployed'}</dd></div>
                <div><dt>Key on this chain</dt><dd>{!shadow.account ? '–' : view.keyRegistered ? 'Registered' : 'Registers with first action'}</dd></div>
                {link.address && <div><dt>Wallet</dt><dd>{shortHex(link.address)}</dd></div>}
              </dl>
            </section>
            <section className="ex-card">
              <h2 className="ex-title-logo"><img src={starknetLedger.logo} alt="" width={22} height={22} />Starknet ledger</h2>
              <p className="ex-note">Signed orders can be posted here so any relayer can read them. It holds no funds; your money stays in the vault.</p>
              <dl className="ex-sum">
                <div><dt>Ledger</dt><dd>{starknetLedger.address ? shortHex(starknetLedger.address) : 'Not deployed'}</dd></div>
                <div><dt>Starknet wallet</dt><dd>{stark.address ? shortHex(stark.address) : 'Not connected'}</dd></div>
              </dl>
              {starknetLedger.address && (stark.address
                ? <button className="ex-btn" type="button" onClick={stark.disconnect}>Disconnect Starknet</button>
                : <div className="ex-wallets">{stark.wallets.length ? stark.wallets.map((w) => <button key={w.name} className="ex-btn" type="button" onClick={() => void stark.connect(w).catch(() => undefined)}>{w.icon ? <img src={w.icon} alt="" width={18} height={18} /> : null}{w.name}</button>) : <span className="ex-note">No Starknet wallet found in this browser.</span>}</div>)}
            </section>
          </aside>

          <section className="ex-main" aria-label="Trade">
            <div className="ex-tabs" role="tablist">
              {TABS.map(([id, label]) => <button key={id} role="tab" type="button" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
            </div>
            <div className="ex-panel" key={tab}>
              <label className="ex-chainpick">
                <img src={chain.logo} alt="" width={20} height={20} />
                <span>Chain</span>
                <select value={chain.chainId} onChange={(ev) => setChain(activeEvmChains.find((c) => c.chainId === Number(ev.target.value)) ?? chain)}>
                  {activeEvmChains.map((c) => <option key={c.chainId} value={c.chainId}>{c.name}</option>)}
                </select>
              </label>
              <Panel chain={chain} account={shadow.account} view={view} link={link} stark={stark} ask={setRequest} />
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
