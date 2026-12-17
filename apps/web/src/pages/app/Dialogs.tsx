import ConnectHint from './ConnectHint';
import { feeFor, feeNote, relayGate, useFeeQuote, type RelayGate } from './feeQuote';
import { useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { explorerTxUrl } from '../../lib/evmChains';
import { depositToVault } from '../../lib/vault/chain';
import { formatAmount, parseAmount, shortHex } from '../../lib/vault/format';
import { RELAYER_FEE_BPS, signWithdraw } from '../../lib/vault/trade';
import { DELIVERY_LABEL, sendSigned, useAction, type Delivery } from './actions';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { AccountGate } from './AccountSection';
import { BalanceLine, ChainPicker, Modal, NotDeployed, Progress, SuccessMark, TokenPicker, codeClass, fieldLabel, inputClass, primaryBtn, secondaryBtn, warnBox } from './kit';

export function Done({ done, chain, onClose }: { done: { message: string; hash?: string }; chain: AppCtx['chain']; onClose: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 text-[#a3f0a3]">
      <div className="flex items-center gap-3"><SuccessMark /><p className="text-sm text-[#e9e4f5]">{done.message}</p></div>
      {done.hash && /^0x[0-9a-fA-F]{64}$/.test(done.hash) && chain.explorerUrl && <a className={`${codeClass} text-[#cfc8e4] underline underline-offset-4`} href={explorerTxUrl(chain, done.hash) ?? undefined} target="_blank" rel="noreferrer">View {shortHex(done.hash)}</a>}
      <button className={secondaryBtn} onClick={onClose}>Close</button>
    </div>
  );
}

type DepositMethod = 'transfer' | 'route' | 'wallet';
const DEPOSIT_METHODS: { id: DepositMethod; title: string; text: string }[] = [
  { id: 'transfer', title: 'Deposit by transfer', text: 'Get an address and send to it from any wallet or exchange. Not private: the transfer and the deposit are public.' },
  { id: 'route', title: 'Private route', text: 'Pay through an exchange route so your wallet is not linked to your account on-chain. Takes a few minutes and has exchange fees.' },
  { id: 'wallet', title: 'From my wallet', text: 'Connect a wallet and deposit straight into the vault. That wallet is linked to your account on-chain.' },
];

type WithdrawMethod = 'route' | 'feed';
const WITHDRAW_METHODS: { id: WithdrawMethod; title: string; text: string }[] = [
  { id: 'route', title: 'Private route', text: 'Pay out through an exchange route so the payout address is not linked to your account on-chain. Takes a few minutes and has exchange fees.' },
  { id: 'feed', title: 'Relayer feed', text: 'Sign here and a relayer sends it. No wallet or gas. The vault pays straight to the address you choose, so that address is linked to your account on-chain.' },
];

/** First step of Deposit and Withdraw: pick how, then continue. Nothing connects until the next step. */
function MethodChoice<T extends string>({ methods, label, onContinue }: { methods: { id: T; title: string; text: string }[]; label: string; onContinue: (m: T) => void }) {
  const [picked, setPicked] = useState<T | null>(null);
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label={label} className="space-y-2.5">
        {methods.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={picked === m.id} onClick={() => setPicked(m.id)} className={`w-full rounded-xl border px-4 py-3.5 text-left transition ${picked === m.id ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03] hover:bg-white/[.06]'}`}>
            <span className="block text-sm font-semibold text-white">{m.title}</span>
            <span className="mt-1 block text-[12px] leading-5 text-[#9d96b2]">{m.text}</span>
          </button>
        ))}
      </div>
      <button className={primaryBtn + ' w-full'} disabled={!picked} onClick={() => picked && onContinue(picked)}>Continue</button>
    </div>
  );
}

export function DepositDialog({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { chain, setChain, account, view, link } = ctx;
  const [token, setToken] = useState<string>(view.tokens[0]?.address ?? '');
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<'choose' | 'wallet'>('choose');
  const a = useAction();
  const getWallet = useWalletClient(link, chain);
  const meta = view.tokens.find((t) => t.address.toLowerCase() === token.toLowerCase()) ?? view.tokens[0];
  const parsed = meta ? parseAmount(amount, meta.decimals) : null;
  const have = meta ? view.wallet[meta.address.toLowerCase()] : undefined;
  const tooMuch = parsed !== null && have !== undefined && parsed > have;
  const options = view.tokens.map((t) => ({ address: t.address, symbol: t.symbol }));

  const submit = () => a.run(async (step) => {
    const pub = publicClientFor(chain);
    if (!pub || !account || !chain.vault || !link.address || !meta || parsed === null) throw new Error('Connect a wallet and enter an amount.');
    const wallet = await getWallet();
    const hash = await depositToVault(pub, wallet, { vault: chain.vault, account: account.accountId, token: meta.address as Address, amount: parsed, owner: link.address }, step);
    view.refresh();
    return { message: `Deposited ${amount} ${meta.symbol} into your shadow account.`, hash };
  });

  return (
    <Modal title="Deposit" subtitle={step === 'choose' ? 'Choose how to put funds into your shadow account.' : 'Move tokens from your wallet into the vault, credited to your shadow account.'} onClose={onClose} locked={a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : a.done ? <Done done={a.done} chain={chain} onClose={onClose} /> : step === 'choose' ? (
        <MethodChoice methods={DEPOSIT_METHODS} label="How do you want to deposit?" onContinue={(m) => (m === 'wallet' ? setStep('wallet') : ctx.open(m === 'transfer' ? 'transfer-deposit' : 'route-deposit'))} />
      ) : (
        <div className="space-y-5">
          <ChainPicker value={chain} onChange={setChain} />
          {(!chain.vault || ctx.activation.of(chain) === 'inactive') && <NotDeployed ctx={ctx} onClose={onClose} />}
          <div>
            <span className={fieldLabel}>Amount</span>
            <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
              <input inputMode="decimal" className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-[#746d89]" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
              <div className="w-[130px]"><TokenPicker chain={chain} value={token} onChange={setToken} options={options} onImport={view.addToken} /></div>
            </div>
            {link.address && meta && <p className="mt-2 text-[10px] text-[#8b8499]">Wallet balance: {have === undefined ? '…' : formatAmount(have, meta.decimals)} {meta.symbol}{have ? <button className="ml-2 underline" onClick={() => setAmount(formatAmount(have, meta.decimals, 18))}>Max</button> : null}</p>}
          </div>
          <div className="space-y-1 rounded-xl border border-white/[.08] bg-white/[.025] p-3 text-[10px] text-[#9d96b2]"><p>Credited to account</p><p className={`${codeClass} break-all text-[#e9e4f5]`}>{account.accountId}</p><p className="pt-1">Your wallet has no rights over it afterwards. Only your recovery words do.</p></div>
          {a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{a.error}</p>}
          {!a.busy && <button type="button" className="text-[12px] text-[#9d96b2] underline underline-offset-4" onClick={() => setStep('choose')}>Back to deposit options</button>}
          {a.busy ? <Progress step={a.step} /> : !link.address ? (
            <><button className={primaryBtn + ' w-full'} onClick={link.connect}>Connect wallet</button><ConnectHint /></>
          ) : (
            <button className={primaryBtn + ' w-full'} disabled={!chain.vault || ctx.activation.of(chain) === 'inactive' || parsed === null || parsed === 0n || tooMuch} onClick={() => void submit()}>{tooMuch ? 'More than your wallet holds' : 'Deposit'}</button>
          )}
        </div>
      )}
    </Modal>
  );
}

export function WithdrawDialog({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const [token, setToken] = useState<string>(view.tokens[0]?.address ?? '');
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const fee = RELAYER_FEE_BPS;
  const quote = useFeeQuote(chain, view);
  const [via, setVia] = useState<Delivery>('feed');
  const [step, setStep] = useState<'choose' | 'feed'>('choose');
  const a = useAction();
  const getWallet = useWalletClient(link, chain);
  const meta = view.tokens.find((t) => t.address.toLowerCase() === token.toLowerCase()) ?? view.tokens[0];
  const parsed = meta ? parseAmount(amount, meta.decimals) : null;
  const have = meta ? view.vault[meta.address.toLowerCase()] ?? 0n : 0n;
  const dest = to.trim() || link.address || '';
  const gate = meta ? relayGate(quote, via, meta.address as Address, meta.decimals, meta.symbol, parsed) : undefined;
  const destOk = isAddress(dest, { strict: false });
  const options = useMemo(() => view.tokens.map((t) => ({ address: t.address, symbol: t.symbol })), [view.tokens]);

  const submit = () => a.run(async (step) => {
    if (!account || !chain.vault || !meta || parsed === null) throw new Error('Check the amount and destination.');
    step('Signing with your ML-DSA key');
    const signed = signWithdraw({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: feeFor(quote, via) }, { token: meta.address as Address, amount: parsed, to: dest as Address });
    return sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
  });

  return (
    <Modal title="Withdraw" subtitle="Sign a withdrawal. A relayer sends it, so you do not need a wallet or gas." onClose={onClose} locked={a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : a.done ? <Done done={a.done} chain={chain} onClose={onClose} /> : step === 'choose' ? (
        <MethodChoice methods={WITHDRAW_METHODS} label="How do you want to withdraw?" onContinue={(m) => (m === 'feed' ? setStep('feed') : ctx.open('route-withdraw'))} />
      ) : (
        <div className="space-y-5">
          <ChainPicker value={chain} onChange={setChain} />
          {(!chain.vault || ctx.activation.of(chain) === 'inactive') && <NotDeployed ctx={ctx} onClose={onClose} />}
          <div>
            <span className={fieldLabel}>Amount</span>
            <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
              <input inputMode="decimal" className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-[#746d89]" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
              <div className="w-[130px]"><TokenPicker chain={chain} value={token} onChange={setToken} options={options} onImport={view.addToken} /></div>
            </div>
            {meta && <BalanceLine have={have} decimals={meta.decimals} symbol={meta.symbol} onPick={setAmount} />}
          </div>
          <label className="block"><span className={fieldLabel}>Send to</span><input className={inputClass} placeholder={link.address ?? '0x… destination address'} value={to} onChange={(e) => setTo(e.target.value)} spellCheck={false} /></label>
          <Options via={via} setVia={setVia} gate={gate} ledger={stark.configured} delivery={false} note={meta ? feeNote(quote, meta.address as Address, meta.symbol, meta.decimals, parsed) : null} />
          {parsed !== null && parsed > have && <p className="text-[12px] text-[#ff9b86]">More than your ledger balance.</p>}
          {!a.busy && <button type="button" className="text-[12px] text-[#9d96b2] underline underline-offset-4" onClick={() => setStep('choose')}>Back to withdraw options</button>}
          {a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{a.error}</p>}
          {a.busy ? <Progress step={a.step} /> : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || ctx.activation.of(chain) === 'inactive' || parsed === null || parsed === 0n || parsed > have || !destOk || !!gate?.tooSmall} onClick={() => void submit()}>Sign and send</button>}
        </div>
      )}
    </Modal>
  );
}

const deliveryHint = (d: Delivery, ledger: boolean) => (d === 'feed' ? (ledger ? 'No wallet or gas. Nullpools posts it to the public Starknet ledger from its own wallet, and a relayer picks it up. Your wallet never appears.' : 'No wallet or gas. A relayer picks it up.') : d === 'ledger' ? 'Posted on Starknet with your own Starknet wallet, so it does not depend on Nullpools. Relayers read it from there.' : 'You send it yourself from an EVM wallet and pay the gas.');

/** The relayer fee note and the delivery choice. Until a method is picked only the two options show; the caller keeps its submit button hidden until `picked` is true. */
export function Options({ via, setVia, ledger, delivery = true, note, picked = true, setPicked, gate }: { via: Delivery; setVia: (d: Delivery) => void; ledger: boolean; delivery?: boolean; note?: string | null; picked?: boolean; setPicked?: (p: boolean) => void; gate?: RelayGate }) {
  const deliveries: Delivery[] = ['feed', 'self'];
  return (
    <div className="space-y-4">
      {delivery && picked && via === 'self' ? (
        <p className="rounded-xl border border-white/[.1] bg-white/[.03] px-3 py-2.5 text-[11px] leading-5 text-[#8b8499]"><span className="font-semibold text-[#e9e4f5]">No relayer fee.</span> You send it yourself and pay the network gas from your wallet, so any amount works.</p>
      ) : (
        <>
          <p className="rounded-xl border border-white/[.1] bg-white/[.03] px-3 py-2.5 text-[11px] leading-5 text-[#8b8499]"><span className="font-semibold text-[#e9e4f5]">Relayer fee: network gas + 20%, plus 0.2% of the amount.</span> Signed inside your order. It pays whoever submits the order and covers their gas. {note ?? 'The vault never takes more than 1% of an order.'}</p>
          {gate?.minText && (
            <p className={`text-[11px] leading-5 ${gate.tooSmall ? 'text-[#ff9b86]' : 'text-[#8b8499]'}`}>
              Minimum through a relayer: <span className="font-semibold">{gate.minText} {gate.symbol}</span>.{' '}
              {gate.tooSmall ? (delivery ? <>This amount is too small for it. Use a larger amount, or <button type="button" className="font-semibold underline underline-offset-4" onClick={() => { setVia('self'); setPicked?.(true); }}>execute it yourself</button> with no minimum.</> : 'This amount is too small for it. Use a larger amount.') : delivery ? 'For a smaller amount, execute it yourself.' : ''}
            </p>
          )}
        </>
      )}
      {delivery && (picked ? (
        <div>
          <p className="flex items-center justify-between gap-3 text-[11px] text-[#8b8499]"><span>Deliver through: <span className="font-semibold text-[#e9e4f5]">{DELIVERY_LABEL[via]}</span></span>{setPicked && <button type="button" className="underline underline-offset-4 hover:text-[#e9e4f5]" onClick={() => setPicked(false)}>Change</button>}</p>
          {via !== 'feed' && <p className={`${warnBox} mt-2`}>{via === 'ledger' ? 'Your Starknet wallet posts this order, so that wallet becomes visibly linked to your account.' : 'Your EVM wallet sends this transaction, so that wallet becomes visibly linked to your account.'} Use the relayer feed to keep them apart.</p>}
          <p className="mt-2 text-[10px] leading-5 text-[#8b8499]">{deliveryHint(via, ledger)}</p>
        </div>
      ) : (
        <div><span className={fieldLabel}>Deliver through</span>
          <div className={`grid gap-2 ${deliveries.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>{deliveries.map((d) => <button key={d} type="button" onClick={() => { setVia(d); setPicked?.(true); }} className="rounded-xl border border-white/[.1] bg-white/[.03] px-3 py-2.5 text-[12px] font-semibold transition hover:border-white/[.28] hover:bg-white/[.06]">{DELIVERY_LABEL[d]}</button>)}</div>
        </div>
      ))}
    </div>
  );
}

