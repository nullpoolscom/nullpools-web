import { motion } from 'framer-motion';
import { Copy, KeyRound, Lock, ShieldCheck, Trash2, WifiOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { accountFromSeed } from '../../lib/mldsa/orders';
import { wordsToSeed } from '../../lib/vault/seedVault';
import { shortHex } from '../../lib/vault/format';
import { useOnline, type AppCtx } from './ctx';
import { DetailRow, PageTitle, Progress, codeClass, fieldLabel, inputClass, primaryBtn, secondaryBtn, subCard, noticeOk, noticeWarn, warnBox, noticeError } from './kit';

/** Account setup: offline gate, backup words, 3-word check, passphrase. Shown wherever an unlocked account is needed. */
export function AccountGate({ ctx, title = 'Unlock your shadow account' }: { ctx: AppCtx; title?: string }) {
  const { acct } = ctx;
  return (
    <div className={`${subCard} p-6 sm:p-8`}>
      <h2 className="np-display text-xl font-semibold tracking-[-.04em]">{title}</h2>
      <p className="mt-2 text-sm text-[#9d96b2]">{acct.phase === 'none' ? 'You need a shadow account to hold balances and sign orders. It takes a minute, and the recovery words never leave this device.' : 'Your account is stored encrypted in this browser. Enter your passphrase to use it.'}</p>
      <div className="mt-6"><AccountFlow ctx={ctx} /></div>
    </div>
  );
}

function AccountFlow({ ctx }: { ctx: AppCtx }) {
  const { acct } = ctx;
  if (acct.phase === 'backup') return <BackupStep ctx={ctx} />;
  if (acct.phase === 'locked') return <UnlockForm ctx={ctx} />;
  return <StartStep ctx={ctx} />;
}

function StartStep({ ctx }: { ctx: AppCtx }) {
  const { acct } = ctx;
  const online = useOnline();
  const [restoring, setRestoring] = useState(false);
  const [skip, setSkip] = useState(false);
  if (restoring) return <RestoreForm ctx={ctx} onBack={() => setRestoring(false)} />;
  const ready = !online || skip;
  return (
    <div>
      <motion.div layout className={`!p-4 ${online ? noticeWarn : noticeOk}`}>
        <div className="flex items-center gap-2 font-semibold"><WifiOff size={15} />{online ? 'First, turn off your internet' : 'You are offline. Good to go.'}</div>
        <p className="mt-1.5">{online ? 'Your recovery words are created on this device. Disconnect Wi‑Fi and mobile data before you continue, so nothing can see them while they exist on screen. You can reconnect right after you have written them down.' : 'Create the account now. Reconnect once you have written the words down and finished the check.'}</p>
      </motion.div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className={primaryBtn} disabled={!ready} onClick={acct.startCreate}><KeyRound size={16} />Create shadow account</button>
        <button className={secondaryBtn} onClick={() => setRestoring(true)}>Restore from words</button>
      </div>
      {online && !skip && <button onClick={() => setSkip(true)} className="mt-4 text-[11px] text-[#8b8499] underline underline-offset-4 hover:text-[#cfc8e4]">I cannot go offline, continue anyway</button>}
    </div>
  );
}

/** A passphrase box that no password manager picks up. It is a masked text box rather than type="password", because Chrome offers to suggest and save anything typed as a password. */
function PassInput({ value, onChange, className = inputClass, autoFocus, label }: { value: string; onChange: (v: string) => void; className?: string; autoFocus?: boolean; label?: string }) {
  return <input type="text" name="np-passphrase-field" aria-label={label} autoFocus={autoFocus} className={className} style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} inputMode="text" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" value={value} onChange={(e) => onChange(e.target.value)} />;
}

function BackupStep({ ctx }: { ctx: AppCtx }) {
  const { acct } = ctx;
  const words = useMemo(() => (acct.words ?? '').split(/\s+/).filter(Boolean), [acct.words]);
  const picks = useMemo(() => { const set = new Set<number>(); while (set.size < 3 && words.length >= 3) set.add(Math.floor(Math.random() * words.length)); return [...set].sort((a, b) => a - b); }, [words]);
  const [stage, setStage] = useState<'write' | 'check' | 'final'>('write');
  const [ticks, setTicks] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const correct = picks.every((p, i) => answers[i]?.trim().toLowerCase() === words[p]);
  const passOk = pass.length >= 8 && pass === again;

  if (stage === 'write') {
    return (
      <div>
        <p className="text-[12px] text-[#b5aecb]">Write these {words.length} words on paper, in order. They derive the post-quantum key (ML-DSA) that signs every order. Anyone with them controls your balances. Nobody can recover them for you.</p>
        <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Recovery words">
          {words.map((w, i) => <li key={i} className="flex items-center gap-2 rounded-lg border border-white/[.09] bg-white/[.03] px-3 py-2 text-[12px]"><span className="w-5 text-right text-[10px] text-[#7d768f]">{i + 1}</span><span className={`${codeClass} font-semibold`}>{w}</span></li>)}
        </ol>
        <div className="mt-5 flex flex-wrap gap-3">
          <button className={primaryBtn} onClick={() => setStage('check')}>I wrote them down</button>
          <button className={secondaryBtn} onClick={acct.cancelCreate}>Cancel</button>
        </div>
      </div>
    );
  }
  if (stage === 'final') {
    const all = ticks.every(Boolean);
    const items: [string, React.ReactNode][] = [
      ['pass', <>I will remember my <b>passphrase</b>. I need it every time I unlock my account, log in or sign a transaction.</>],
      ['words', <>I wrote all <b>{words.length} recovery words</b> on paper, in order, and stored the paper somewhere safe. They are not in a screenshot, a note app or a cloud drive.</>],
      ['none', <>I understand there is <b>no recovery</b>. If I lose the passphrase and the {words.length} words, nobody can restore my account or my balances.</>],
    ];
    return (
      <div className="np-paper">
        <h3>Last step. Read this before you finish.</h3>
        <p className="np-paper-sub">Your account lives only in this browser. There is no server and no recovery. Nobody at Nullpools can reset it for you.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="np-paper-label">Passphrase (8+ characters)</span><PassInput className="np-paper-input" value={pass} onChange={setPass} label="Passphrase" /></label>
          <label><span className="np-paper-label">Repeat passphrase</span><PassInput className="np-paper-input" value={again} onChange={setAgain} label="Repeat passphrase" /></label>
        </div>
        <div className="np-paper-stop"><b>If you lose either one, your funds are gone for good.</b><br />You type the passphrase every time you unlock, log in or sign a transaction. Your browser will not remember it for you, and no password manager is offered here on purpose.</div>
        {items.map(([id, text], i) => (
          <label key={id} className="np-paper-check" data-on={ticks[i]}>
            <input type="checkbox" checked={ticks[i]} onChange={(e) => setTicks((t) => t.map((v, j) => (j === i ? e.target.checked : v)) as [boolean, boolean, boolean])} />
            <span className="np-paper-box" aria-hidden="true">{ticks[i] ? '✓' : ''}</span>
            <span>{text}</span>
          </label>
        ))}
        <p className="np-paper-small">The passphrase only encrypts the key inside this browser. The {words.length} words are the real backup.</p>
        {acct.error && <p role="alert" className="np-paper-error">{acct.error}</p>}
        {acct.busy && <div className="mb-4"><Progress step="Securing your account" /></div>}
        <button className="np-paper-btn" disabled={!all || !passOk || acct.busy} onClick={() => void acct.confirmBackup(pass)}>{acct.busy ? 'Securing' : 'Create account'}</button>
        <button className="np-paper-btn np-paper-ghost" onClick={() => setStage('check')}>Back</button>
        <p className="np-paper-small" style={{ marginTop: 10 }}>{!passOk ? 'Enter the same passphrase twice, 8 characters or more.' : !all ? 'Create account unlocks when all three boxes are ticked.' : 'Ready.'}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-[12px] text-[#b5aecb]">Quick check. Type the words you wrote down.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {picks.map((p, i) => (
          <label key={p}><span className={fieldLabel}>Word #{p + 1}</span><input className={inputClass} autoComplete="off" autoCapitalize="none" spellCheck={false} value={answers[i]} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))} /></label>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className={primaryBtn} disabled={!correct} onClick={() => setStage('final')}>Continue</button>
        <button className={secondaryBtn} onClick={() => setStage('write')}>Back to words</button>
      </div>
    </div>
  );
}

function RestoreForm({ ctx, onBack }: { ctx: AppCtx; onBack: () => void }) {
  const { acct } = ctx;
  const [phrase, setPhrase] = useState('');
  const [pass, setPass] = useState('');
  const preview = useMemo(() => { try { return accountFromSeed(wordsToSeed(phrase.trim().toLowerCase())).accountId; } catch { return null; } }, [phrase]);
  return (
    <div>
      <label><span className={fieldLabel}>Recovery words</span><textarea rows={3} className={`${inputClass} resize-none`} autoCapitalize="none" spellCheck={false} value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label>
      <p className={`mt-2 ${codeClass} ${preview ? 'text-[#a3f0a3]' : 'text-[#7d768f]'}`}>{preview ? `Account ID ${shortHex(preview, 10, 8)}` : 'The account ID shows here once the words are valid.'}</p>
      <label className="mt-4 block"><span className={fieldLabel}>New passphrase (8+ characters)</span><PassInput value={pass} onChange={setPass} label="New passphrase" /></label>
      {acct.error && <p role="alert" className={`mt-3 ${noticeError}`}>{acct.error}</p>}
      <div className="mt-5 flex flex-col gap-3">{acct.busy && <Progress step="Restoring your account" />}<div className="flex gap-3"><button className={primaryBtn} disabled={!preview || pass.length < 8 || acct.busy} onClick={() => void acct.restore(phrase.trim().toLowerCase(), pass)}>{acct.busy ? 'Restoring' : 'Restore account'}</button><button className={secondaryBtn} onClick={onBack}>Back</button></div></div>
    </div>
  );
}

function UnlockForm({ ctx }: { ctx: AppCtx }) {
  const { acct } = ctx;
  const [pass, setPass] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); void acct.unlock(pass); }}>
      <label><span className={fieldLabel}>Passphrase</span><PassInput autoFocus value={pass} onChange={setPass} label="Passphrase" /></label>
      {acct.error && <p role="alert" className={`np-shake mt-3 ${noticeError}`}>{acct.error}</p>}
      {acct.busy && <div className="mt-4"><Progress step="Unlocking your account" /></div>}
      <button className={`${primaryBtn} mt-5`} disabled={!pass || acct.busy}>{acct.busy ? 'Unlocking' : <><Lock size={15} />Unlock</>}</button>
    </form>
  );
}

export default function AccountSection({ ctx }: { ctx: AppCtx }) {
  const { acct, account } = ctx;
  const [confirmForget, setConfirmForget] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <PageTitle title="Account" subtitle="Your shadow account is a post-quantum ML-DSA key, derived from your recovery words. It lives in this browser, encrypted." />
      {acct.phase !== 'unlocked' || !account ? <AccountGate ctx={ctx} title={acct.phase === 'none' ? 'Create your shadow account' : acct.phase === 'backup' ? 'Back up your recovery words' : 'Unlock your shadow account'} /> : (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
          <div className={`${subCard} p-6`}>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#a3f0a3]"><ShieldCheck size={15} />Unlocked</div>
            <p className="mt-4 text-[10px] font-semibold text-[#8f889f]">Account ID</p>
            <p className={`${codeClass} mt-1.5 break-all text-[12px] text-[#e9e4f5]`}>{account.accountId}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button className={secondaryBtn} onClick={() => { void navigator.clipboard?.writeText(account.accountId); setCopied(true); window.setTimeout(() => setCopied(false), 1400); }}><Copy size={15} />{copied ? 'Copied' : 'Copy ID'}</button>
              <button className={secondaryBtn} onClick={acct.lock}><Lock size={15} />Lock now</button>
            </div>
            <div className="mt-6 space-y-2.5 border-t border-white/[.08] pt-5">
              <DetailRow label="Key on chain" value={ctx.view.keyRegistered ? 'Registered' : 'Registered on your first signed action'} />
              <DetailRow label="Auto lock" value="After 15 minutes of no activity" />
              <DetailRow label="Signing" value="In this browser. The key is never sent anywhere." />
            </div>
          </div>
          <div className="space-y-5">
            <div className={`${subCard} p-5 text-[11px] leading-6 text-[#9d96b2]`}><b className="text-[#e9e4f5]">How orders stay yours.</b> Every swap and withdraw is signed here with your ML-DSA key. A relayer can only carry it to the vault. The vault checks the signature again and refuses anything that does not match.</div>
            <div className={`${subCard} p-5`}>
              <p className="text-[12px] font-semibold">Remove from this browser</p>
              <p className="mt-1 text-[11px] leading-5 text-[#8b8499]">This deletes the encrypted key here. Your balances stay in the vault. Restore them anytime with your recovery words.</p>
              {confirmForget ? <div className="mt-3 flex gap-2"><button className={`${secondaryBtn} border-[#ff8d70]/40 text-[#ffb49b]`} onClick={() => { acct.forget(); setConfirmForget(false); }}><Trash2 size={15} />Yes, remove</button><button className={secondaryBtn} onClick={() => setConfirmForget(false)}>Keep</button></div> : <button className={`${secondaryBtn} mt-3`} onClick={() => setConfirmForget(true)}><Trash2 size={15} />Remove account</button>}
            </div>
            <div className={warnBox}>The recovery words are the only backup. Nullpools cannot reset them.</div>
          </div>
        </div>
      )}
    </div>
  );
}
