import { motion } from 'framer-motion';
import { Copy, KeyRound, Lock, ShieldCheck, Trash2, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { accountFromSeed } from '../../lib/mldsa/orders';
import { wordsToSeed } from '../../lib/vault/seedVault';
import { WordGrid } from './WordGrid';
import { decoys, emptyWords, joinWords, shuffled } from './wordTools';
import { shortHex } from '../../lib/vault/format';
import { useOnline, type AppCtx } from './ctx';
import { DetailRow, PageTitle, Progress, codeClass, fieldLabel, inputClass, primaryBtn, secondaryBtn, subCard, noticeOk, noticeWarn, warnBox, noticeError } from './kit';

/** Account setup: offline gate, backup words, word check, passphrase. Shown wherever an unlocked account is needed. The heading follows the step, so a new account never says "Unlock". */
export function AccountGate({ ctx, title }: { ctx: AppCtx; title?: string }) {
  const { acct } = ctx;
  const [restoring, setRestoring] = useState(false);
  const fresh = acct.phase === 'none';
  const heading = fresh ? (restoring ? 'Restore your shadow account' : 'Create your shadow account') : acct.phase === 'backup' ? 'Back up your recovery words' : (title ?? 'Unlock your shadow account');
  const sub = fresh
    ? (restoring ? 'Enter your 24 recovery words, one per box, then choose a new passphrase for this browser. The words never leave this device.' : 'You need a shadow account to hold balances and sign orders. It takes a minute, and the recovery words never leave this device.')
    : acct.phase === 'backup' ? 'Write the words down first. They are the only backup of this account.' : 'Your account is stored encrypted in this browser. Enter your passphrase to use it.';
  return (
    <div className={`${subCard} p-6 sm:p-8`}>
      <h2 className="np-display text-xl font-semibold tracking-[-.04em]">{heading}</h2>
      <p className="mt-2 text-sm text-[#9d96b2]">{sub}</p>
      <div className="mt-6"><AccountFlow ctx={ctx} restoring={restoring} setRestoring={setRestoring} /></div>
    </div>
  );
}

function AccountFlow({ ctx, restoring, setRestoring }: { ctx: AppCtx; restoring: boolean; setRestoring: (v: boolean) => void }) {
  const { acct } = ctx;
  if (acct.phase === 'backup') return <BackupStep ctx={ctx} />;
  if (acct.phase === 'locked') return <UnlockForm ctx={ctx} />;
  if (restoring) return <RestoreForm ctx={ctx} onBack={() => setRestoring(false)} />;
  return <StartStep ctx={ctx} onRestore={() => setRestoring(true)} />;
}

/** Tracks whether the person is offline, or chose to go on anyway. Once that has been true it stays true, so reconnecting halfway through never locks the form again. */
function useOfflineGate() {
  const online = useOnline();
  const [skip, setSkip] = useState(false);
  const [seenOffline, setSeenOffline] = useState(!online);
  useEffect(() => { if (!online) setSeenOffline(true); }, [online]);
  return { online, skip, setSkip, ready: !online || skip || seenOffline };
}

function OfflineNotice({ online, skip, onSkip, onlineBody, offlineBody }: { online: boolean; skip: boolean; onSkip: () => void; onlineBody: string; offlineBody: string }) {
  return (
    <>
      <motion.div layout className={`!p-4 ${online ? noticeWarn : noticeOk}`}>
        <div className="flex items-center gap-2 font-semibold"><WifiOff size={15} />{online ? 'First, turn off your internet' : 'You are offline. Good to go.'}</div>
        <p className="mt-1.5">{online ? onlineBody : offlineBody}</p>
      </motion.div>
      {online && !skip && <button onClick={onSkip} className="mt-4 text-[11px] text-[#8b8499] underline underline-offset-4 hover:text-[#cfc8e4]">I cannot go offline, continue anyway</button>}
    </>
  );
}

function StartStep({ ctx, onRestore }: { ctx: AppCtx; onRestore: () => void }) {
  const { acct } = ctx;
  const gate = useOfflineGate();
  return (
    <div>
      <OfflineNotice online={gate.online} skip={gate.skip} onSkip={() => gate.setSkip(true)} onlineBody="Your recovery words are created on this device. Disconnect Wi‑Fi and mobile data before you continue, so nothing can see them while they exist on screen. You can reconnect right after you have written them down." offlineBody="Create the account now. Reconnect once you have written the words down and finished the check." />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className={primaryBtn} disabled={!gate.ready} onClick={acct.startCreate}><KeyRound size={16} />Create shadow account</button>
        <button className={secondaryBtn} onClick={onRestore}>Restore from words</button>
      </div>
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
  const [picked, setPicked] = useState(false);
  const [ticks, setTicks] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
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
      <p className="text-[12px] text-[#b5aecb]">Quick check. Tap the right word for each number, from the paper you just wrote.</p>
      <WordPicker words={words} picks={picks} onDone={setPicked} />
      <div className="mt-5 flex flex-wrap gap-3">
        <button className={primaryBtn} disabled={!picked} onClick={() => setStage('final')}>Continue</button>
        <button className={secondaryBtn} onClick={() => setStage('write')}>Back to words</button>
      </div>
    </div>
  );
}

/** For each asked position, 9 buttons: the right word and 8 decoys from the same word list. A wrong tap is struck out and the rest are reshuffled. */
function WordPicker({ words, picks, onDone }: { words: string[]; picks: number[]; onDone: (ok: boolean) => void }) {
  const base = useMemo(() => picks.map((p) => [words[p], ...decoys(8, new Set(words))]), [words, picks]);
  const [orders, setOrders] = useState<string[][]>(() => base.map(shuffled));
  const [wrong, setWrong] = useState<Set<string>[]>(() => picks.map(() => new Set<string>()));
  const [chosen, setChosen] = useState<(string | null)[]>(() => picks.map(() => null));
  useEffect(() => { onDone(chosen.every((c, i) => c === words[picks[i]])); }, [chosen, picks, words, onDone]);
  const tap = (qi: number, w: string) => {
    if (chosen[qi]) return;
    if (w === words[picks[qi]]) { setChosen((c) => c.map((x, i) => (i === qi ? w : x))); return; }
    setWrong((ws) => ws.map((x, i) => (i === qi ? new Set(x).add(w) : x)));
    setOrders((os) => os.map((o, i) => (i === qi ? shuffled(o) : o)));
  };
  return (
    <div className="np-wpicks mt-4">
      {picks.map((p, qi) => (
        <div key={p}>
          <span className="mb-1.5 block text-[11px] font-semibold tracking-wide text-[#b5aecb]">Word #{p + 1}</span>
          <div className="np-wpick" role="group" aria-label={`Word ${p + 1}`}>
            {orders[qi].map((w) => {
              const state = chosen[qi] === w ? 'right' : wrong[qi].has(w) ? 'wrong' : 'idle';
              return <button key={w} type="button" data-state={state} disabled={state !== 'idle' || chosen[qi] != null} onClick={() => tap(qi, w)}>{w}</button>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function RestoreForm({ ctx, onBack }: { ctx: AppCtx; onBack: () => void }) {
  const { acct } = ctx;
  const gate = useOfflineGate();
  const [stage, setStage] = useState<'words' | 'pass'>('words');
  const [words, setWords] = useState<string[]>(emptyWords);
  const [pass, setPass] = useState('');
  const phrase = useMemo(() => joinWords(words), [words]);
  const preview = useMemo(() => { if (!phrase) return null; try { return accountFromSeed(wordsToSeed(phrase)).accountId; } catch { return null; } }, [phrase]);
  const full = words.every(Boolean);

  if (stage === 'pass') {
    return (
      <div>
        <p className={`${codeClass} text-[#a3f0a3]`}>{preview ? `Account ID ${shortHex(preview, 10, 8)}` : ''}</p>
        <label className="mt-4 block"><span className={fieldLabel}>New passphrase (8+ characters)</span><PassInput autoFocus value={pass} onChange={setPass} label="New passphrase" /></label>
        <p className="mt-2 text-[11px] leading-5 text-[#8b8499]">The passphrase only encrypts the key inside this browser. You type it each time you unlock. The 24 words stay the real backup.</p>
        {acct.error && <p role="alert" className={`mt-3 ${noticeError}`}>{acct.error}</p>}
        <div className="mt-5 flex flex-col gap-3">{acct.busy && <Progress step="Restoring your account" />}<div className="flex gap-3"><button className={primaryBtn} disabled={!preview || pass.length < 8 || acct.busy} onClick={() => void acct.restore(phrase, pass)}>{acct.busy ? 'Restoring' : 'Restore account'}</button><button className={secondaryBtn} disabled={acct.busy} onClick={() => setStage('words')}>Back</button></div></div>
      </div>
    );
  }
  return (
    <div>
      <OfflineNotice online={gate.online} skip={gate.skip} onSkip={() => gate.setSkip(true)} onlineBody="You are about to type your recovery words. Disconnect Wi‑Fi and mobile data first, so nothing can see them while they are on screen. You can reconnect as soon as the account is restored." offlineBody="Type or paste your words now. Reconnect once the account is restored." />
      <div className="mt-4"><WordGrid words={words} onChange={setWords} disabled={!gate.ready} /></div>
      <p className={`mt-2 ${codeClass} ${preview ? 'text-[#a3f0a3]' : full ? 'text-[#ffa690]' : 'text-[#7d768f]'}`}>{preview ? `Account ID ${shortHex(preview, 10, 8)}` : full ? 'These 24 words are not a valid recovery phrase. Check each box marked in red, or the order.' : 'The account ID shows here once the words are valid.'}</p>
      <div className="mt-4 flex gap-3"><button className={primaryBtn} disabled={!preview} onClick={() => setStage('pass')}>Continue</button><button className={secondaryBtn} onClick={onBack}>Back</button></div>
    </div>
  );
}

export function UnlockForm({ ctx }: { ctx: AppCtx }) {
  const { acct } = ctx;
  const [pass, setPass] = useState('');
  const [help, setHelp] = useState<'closed' | 'open' | 'confirm'>('closed');
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void acct.unlock(pass); }}>
        <label><span className={fieldLabel}>Passphrase</span><PassInput autoFocus value={pass} onChange={setPass} label="Passphrase" /></label>
        {acct.error && <p role="alert" className={`np-shake mt-3 ${noticeError}`}>{acct.error}</p>}
        {acct.busy && <div className="mt-4"><Progress step="Unlocking your account" /></div>}
        <button className={`${primaryBtn} mt-5`} disabled={!pass || acct.busy}>{acct.busy ? 'Unlocking' : <><Lock size={15} />Unlock</>}</button>
      </form>
      <div className="mt-6 border-t border-white/[.08] pt-4">
        {help === 'closed' ? (
          <button type="button" onClick={() => setHelp('open')} className="text-[11px] text-[#8b8499] underline underline-offset-4 hover:text-[#cfc8e4]">Forgot passphrase?</button>
        ) : (
          <div className={`!p-4 ${noticeWarn}`}>
            <p className="font-semibold">Forgot your passphrase?</p>
            <p className="mt-1.5">The passphrase only protects the copy of your key in this browser. Nobody can reset it. Your account itself comes from your 24 recovery words.</p>
            <p className="mt-2"><b>If you have the 24 words:</b> remove the account from this browser, then choose Restore from words and set a new passphrase. You get the same account and the same balances.</p>
            <p className="mt-2"><b>If you do not have the words:</b> the balances in this account cannot be recovered. Creating a new account makes a different account with a new ID.</p>
            <p className="mt-2">Removing deletes only the encrypted copy in this browser. Your balances stay in the vault.</p>
            {help === 'confirm' ? (
              <div className="mt-3 flex gap-2">
                <button type="button" className={`${secondaryBtn} border-[#ff8d70]/40 text-[#ffb49b]`} onClick={() => { acct.forget(); setHelp('closed'); }}><Trash2 size={15} />Yes, remove</button>
                <button type="button" className={secondaryBtn} onClick={() => setHelp('open')}>Keep</button>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <button type="button" className={secondaryBtn} onClick={() => setHelp('confirm')}><Trash2 size={15} />Remove from this browser</button>
                <button type="button" className={secondaryBtn} onClick={() => setHelp('closed')}>Close</button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export default function AccountSection({ ctx }: { ctx: AppCtx }) {
  const { acct, account } = ctx;
  const [confirmForget, setConfirmForget] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <PageTitle title="Account" subtitle="Your shadow account is a post-quantum ML-DSA key, derived from your recovery words. It lives in this browser, encrypted." />
      {acct.phase !== 'unlocked' || !account ? <AccountGate ctx={ctx} /> : (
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
