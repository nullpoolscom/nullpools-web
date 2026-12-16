import { useCallback, useEffect, useRef, useState } from 'react';
import { accountFromSeed, randomSeed, type ShadowAccount } from '../../lib/mldsa/orders';
import { loadSealed, openSeed, saveSealed, sealSeed, seedToWords, wordsToSeed } from '../../lib/vault/seedVault';

export type AccountPhase = 'none' | 'backup' | 'locked' | 'unlocked';

const MIN_PASSPHRASE = 8;
const IDLE_LOCK_MS = 15 * 60_000;

export function useShadowAccount() {
  const [phase, setPhase] = useState<AccountPhase>(() => (loadSealed() ? 'locked' : 'none'));
  const [account, setAccount] = useState<ShadowAccount | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<Uint8Array | null>(null);
  const idle = useRef<number | undefined>(undefined);

  const lock = useCallback(() => {
    pending.current = null;
    setAccount(null);
    setWords(null);
    setPhase(loadSealed() ? 'locked' : 'none');
  }, []);

  // The key only lives in memory, and goes away after a quiet period.
  useEffect(() => {
    if (phase !== 'unlocked') return;
    const reset = () => {
      window.clearTimeout(idle.current);
      idle.current = window.setTimeout(lock, IDLE_LOCK_MS);
    };
    reset();
    const events = ['pointerdown', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, reset));
    return () => {
      window.clearTimeout(idle.current);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [phase, lock]);

  const startCreate = useCallback(() => {
    setError(null);
    const seed = randomSeed();
    pending.current = seed;
    setWords(seedToWords(seed));
    setPhase('backup');
  }, []);

  const seal = useCallback(async (seed: Uint8Array, passphrase: string) => {
    if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use a passphrase of at least ${MIN_PASSPHRASE} characters.`);
    saveSealed(await sealSeed(seed, passphrase));
    setAccount(accountFromSeed(seed));
    pending.current = null;
    setWords(null);
    setPhase('unlocked');
  }, []);

  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }, []);

  const confirmBackup = useCallback(
    (passphrase: string) => run(async () => {
      if (!pending.current) throw new Error('Start again.');
      await seal(pending.current, passphrase);
    }),
    [run, seal],
  );

  const restore = useCallback(
    (phrase: string, passphrase: string) => run(async () => seal(wordsToSeed(phrase), passphrase)),
    [run, seal],
  );

  const unlock = useCallback(
    (passphrase: string) => run(async () => {
      const sealed = loadSealed();
      if (!sealed) throw new Error('No account is stored in this browser.');
      setAccount(accountFromSeed(await openSeed(sealed, passphrase)));
      setPhase('unlocked');
    }),
    [run],
  );

  const forget = useCallback(() => {
    saveSealed(null);
    pending.current = null;
    setAccount(null);
    setWords(null);
    setPhase('none');
  }, []);

  const cancelCreate = useCallback(() => {
    pending.current = null;
    setWords(null);
    setPhase(loadSealed() ? 'locked' : 'none');
  }, []);

  return { phase, account, words, error, busy, startCreate, confirmBackup, cancelCreate, restore, unlock, lock, forget, setError };
}
