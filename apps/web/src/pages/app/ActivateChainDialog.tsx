import ConnectHint from './ConnectHint';
import { useEffect, useState } from 'react';
import type { EvmChainInfo } from '../../lib/evmChains';
import { activateChain, parseActivation, preflight, rememberVaultBlock, type ActivationFile, type Check } from '../../lib/vault/activation';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Modal, Progress, SuccessMark, primaryBtn, secondaryBtn, warnBox } from './kit';

async function loadFile(chain: EvmChainInfo): Promise<ActivationFile> {
  const res = await fetch('/activation.json', { cache: 'no-cache' });
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error('The deployment file is not published on this site yet.');
  const file = parseActivation(await res.json());
  if (!chain.vault || chain.vault.toLowerCase() !== file.vault.toLowerCase()) throw new Error('The deployment file does not match the vault address this app is set up for.');
  return file;
}

export default function ActivateChainDialog({ ctx, chain, onClose }: { ctx: AppCtx; chain: EvmChainInfo; onClose: () => void }) {
  const [file, setFile] = useState<ActivationFile | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const getWallet = useWalletClient(ctx.link, chain);
  const pub = publicClientFor(chain);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const f = await loadFile(chain);
        if (off) return;
        setFile(f);
        if (pub) { const c = await preflight(pub, chain.chainId); if (!off) setChecks(c); }
      } catch (e) {
        if (!off) setError((e as Error).message);
      }
    })();
    return () => { off = true; };
  }, [chain, pub]);

  const ready = !!file && !!checks && checks.every((c) => c.ok);
  const run = async () => {
    if (!file || !pub) return;
    setError(null);
    try {
      setStep('Opening your wallet');
      const wallet = await getWallet();
      const res = await activateChain(pub, wallet, file, (m) => setStep(m));
      if (res.vaultBlock !== undefined) rememberVaultBlock(chain.chainId, res.vaultBlock);
      ctx.activation.refresh(chain);
      setDone(true);
    } catch (e) {
      setError(((e as { shortMessage?: string }).shortMessage ?? (e as Error).message).split('\n')[0] ?? 'Deployment failed.');
    } finally {
      setStep(null);
    }
  };

  return (
    <Modal title={`Deploy on ${chain.name}`} subtitle="Anyone can deploy the pool on a chain. You pay the one-time gas. You get no special rights afterwards." onClose={onClose} locked={!!step}>
      {done ? (
        <div className="flex flex-col items-start gap-4">
          <div className="flex items-center gap-3"><SuccessMark /><p className="text-sm text-[#e9e4f5]">The pool is deployed on {chain.name}. It is live there for everyone.</p></div>
          <button className={secondaryBtn} onClick={onClose}>Close</button>
        </div>
      ) : (
        <div className="space-y-4 text-[12px] leading-6 text-[#b5aecb]">
          <p>This sends three transactions from your wallet: a hashing helper, the ML-DSA verifier and the pool itself. They go to the same address on every chain, so the app knows exactly which code to trust. The pool has no owner and cannot be upgraded.</p>
          <ul className="space-y-1.5">
            {!checks && !error && <li><Progress step={`Checking ${chain.name}`} /></li>}
            {checks?.map((c) => <li key={c.id} className={c.ok ? 'text-[#a3f0a3]' : 'text-[#ffb49b]'}>{c.ok ? '✓' : '✕'} {c.detail}</li>)}
          </ul>
          {chain.compat === 'check' && <div className={warnBox}>This chain's own documentation is unclear about the Cancun opcodes. The test above is what counts.</div>}
          {error && <div className={warnBox}>{error}</div>}
          {step && <Progress step={step} />}
          <div className="flex gap-3">
            {!ctx.link.address ? <><button className={primaryBtn} onClick={ctx.link.connect}>Connect wallet</button><ConnectHint /></> : <button className={primaryBtn} disabled={!ready || !!step} onClick={() => void run()}>Deploy on {chain.name}</button>}
            <button className={secondaryBtn} disabled={!!step} onClick={onClose}>Cancel</button>
          </div>
          <p className="text-[10px] text-[#7d768f]">The contracts are unaudited. Check gas costs in your wallet before you confirm; the verifier is a large contract.</p>
        </div>
      )}
    </Modal>
  );
}
