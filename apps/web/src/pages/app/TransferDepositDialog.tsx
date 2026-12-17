import ConnectHint from './ConnectHint';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { forwarderState, sweepForwarder } from '../../lib/vault/forwarder';
import { formatAmount, shortHex } from '../../lib/vault/format';
import { useAction } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Done } from './Dialogs';
import { ChainPicker, Modal, NotDeployed, Progress, TokenPicker, codeClass, fieldLabel, primaryBtn, secondaryBtn, warnBox } from './kit';

/** Deposit by transfer: a deposit address for this account and token, then a sweep into the vault. */
export default function TransferDepositDialog({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { chain, setChain, account, view, link } = ctx;
  const [token, setToken] = useState<string>(NATIVE_TOKEN);
  const [seen, setSeen] = useState<{ address: Address; waiting: bigint; deployed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const a = useAction();
  const getWallet = useWalletClient(link, chain);
  const pub = publicClientFor(chain);
  const meta = view.tokens.find((t) => t.address.toLowerCase() === token.toLowerCase()) ?? view.tokens[0];
  const decimals = meta?.decimals ?? 18;
  const symbol = meta?.symbol ?? chain.nativeSymbol;
  const options = useMemo(() => view.tokens.map((t) => ({ address: t.address, symbol: t.symbol })), [view.tokens]);
  const live = !!chain.vault && ctx.activation.of(chain) !== 'inactive';

  // Watch the address while this dialog is open.
  useEffect(() => {
    setSeen(null);
    if (!pub || !account || !chain.vault || !live) return;
    let off = false;
    const tick = () => forwarderState(pub, { vault: chain.vault!, account: account.accountId, token: token as Address }).then((s) => { if (!off) setSeen(s); }).catch(() => undefined);
    void tick();
    const t = setInterval(tick, 8000);
    return () => { off = true; clearInterval(t); };
  }, [pub, account, chain.vault, token, live, a.done]);

  const sweep = () => a.run(async (step) => {
    if (!pub || !account || !chain.vault || !link.address || !seen) throw new Error('Connect a wallet first.');
    step('Confirm the sweep in your wallet');
    const wallet = await getWallet();
    const hash = await sweepForwarder(pub, wallet, { vault: chain.vault, account: account.accountId, token: token as Address, owner: link.address, deployed: seen.deployed });
    view.refresh();
    return { message: `Moved ${formatAmount(seen.waiting, decimals)} ${symbol} into your shadow account.`, hash };
  });

  return (
    <Modal title="Deposit by transfer" subtitle="Send to an address from any wallet or exchange. It lands in your vault balance." onClose={onClose} locked={a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : a.done ? <Done done={a.done} chain={chain} onClose={onClose} /> : (
        <div className="space-y-5">
          <ChainPicker value={chain} onChange={setChain} />
          {!live && <NotDeployed ctx={ctx} onClose={onClose} />}
          <div><span className={fieldLabel}>Asset</span><div className="max-w-[200px]"><TokenPicker chain={chain} value={token} onChange={setToken} options={options} onImport={view.addToken} /></div></div>
          {live && (
            <div className="space-y-2 rounded-xl border border-white/[.08] bg-white/[.025] p-3 text-[11px] text-[#9d96b2]">
              <p>Your deposit address for {symbol} on {chain.name}</p>
              <p className={`${codeClass} break-all text-[#e9e4f5]`}>{seen?.address ?? '…'}</p>
              <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} disabled={!seen} onClick={() => { if (seen) { void navigator.clipboard?.writeText(seen.address); setCopied(true); setTimeout(() => setCopied(false), 1500); } }}>{copied ? 'Copied' : 'Copy address'}</button>
              <p className="pt-1">Send only {symbol} on {chain.name}. It works before any code exists at the address, so you can send first. The address belongs to your account and cannot be redirected.</p>
              <p>Waiting at the address: <b className="text-white">{seen ? `${formatAmount(seen.waiting, decimals)} ${symbol}` : '…'}</b></p>
            </div>
          )}
          <p className={warnBox}>This is a convenience, not a privacy feature. The transfer to the address and the vault deposit are both public, and the address is derived from your account id.</p>
          {a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{a.error}</p>}
          {a.busy ? <Progress step={a.step} /> : !link.address ? <><button className={primaryBtn + ' w-full'} onClick={link.connect}>Connect wallet to sweep</button><ConnectHint /></> : (
            <button className={primaryBtn + ' w-full'} disabled={!live || !seen || seen.waiting === 0n} onClick={() => void sweep()}>{seen && seen.waiting > 0n ? 'Sweep into vault' : 'Nothing to sweep yet'}</button>
          )}
          <p className="text-[10px] leading-5 text-[#8b8499]">Anyone can run the sweep, and it costs gas on {chain.name}. Funds stay at the address until it runs.</p>
        </div>
      )}
    </Modal>
  );
}
