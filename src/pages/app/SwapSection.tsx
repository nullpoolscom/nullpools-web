import { ArrowDownUp, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { requestSwapQuote, type SwapQuote } from '../../lib/vault/api';
import { formatAmount, parseAmount } from '../../lib/vault/format';
import { signSwap } from '../../lib/vault/trade';
import { sendSigned, useAction, type Delivery } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { useWalletClient } from './data';
import { Options } from './Dialogs';
import { ChainPicker, DetailRow, PageTitle, Progress, SuccessMark, TokenPicker, fieldLabel, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';

const QUOTE_SECONDS = 25;
const SLIPPAGE = [50, 100, 300] as const;

export default function SwapSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const [tin, setTin] = useState('');
  const [tout, setTout] = useState('');
  const [amount, setAmount] = useState('');
  const [slip, setSlip] = useState<number>(100);
  const [fee, setFee] = useState<bigint>(10n);
  const [via, setVia] = useState<Delivery>('feed');
  const [quote, setQuote] = useState<{ q: SwapQuote; at: number; key: string } | null>(null);
  const [left, setLeft] = useState(0);
  const [newTok, setNewTok] = useState('');
  const [tokErr, setTokErr] = useState<string | null>(null);
  const quoting = useAction();
  const send = useAction();
  const getWallet = useWalletClient(link, chain);

  const options = useMemo(() => view.tokens.map((t) => ({ address: t.address, symbol: t.symbol })), [view.tokens]);
  const inMeta = view.tokens.find((t) => t.address.toLowerCase() === tin.toLowerCase()) ?? view.tokens[0];
  const outMeta = view.tokens.find((t) => t.address.toLowerCase() === tout.toLowerCase()) ?? view.tokens.find((t) => t !== inMeta) ?? view.tokens[0];
  const parsed = inMeta ? parseAmount(amount, inMeta.decimals) : null;
  const have = inMeta ? view.vault[inMeta.address.toLowerCase()] ?? 0n : 0n;
  const key = `${chain.chainId}:${inMeta?.address}:${outMeta?.address}:${amount}:${slip}`;
  const fresh = quote && quote.key === key && left > 0 ? quote.q : null;

  useEffect(() => {
    if (!quote) return;
    const tick = () => setLeft(Math.max(0, QUOTE_SECONDS - Math.floor((Date.now() - quote.at) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [quote]);

  const getQuote = () => quoting.run(async () => {
    if (!inMeta || !outMeta || parsed === null || parsed === 0n || !view.executor) throw new Error(view.executor ? 'Enter an amount.' : 'The vault executor is not known yet.');
    if (inMeta.address === outMeta.address) throw new Error('Pick two different tokens.');
    const q = await requestSwapQuote({ chainId: chain.chainId, tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, executor: view.executor, slippageBps: slip });
    setQuote({ q, at: Date.now(), key });
    return { message: 'Quote ready' };
  });

  const submit = () => send.run(async (step) => {
    if (!account || !chain.vault || !inMeta || !outMeta || parsed === null || !fresh) throw new Error('Get a fresh quote first.');
    step('Signing with your ML-DSA key');
    const signed = signSwap({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee }, { tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, minOut: fresh.minOut, route: { target: fresh.target, data: fresh.data } });
    const done = await sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
    setQuote(null);
    return done;
  });

  const addToken = async () => {
    setTokErr(null);
    try { await view.addToken(newTok.trim()); setNewTok(''); } catch (e) { setTokErr(e instanceof Error ? e.message.split('\n')[0] ?? 'Not a token on this chain.' : 'Not a token on this chain.'); }
  };

  if (!account) return <div><PageTitle title="Swap" /><AccountGate ctx={ctx} /></div>;

  return (
    <div>
      <PageTitle title="Swap" subtitle="Sign a swap with your shadow account. A relayer runs it through the vault and the result lands back in your balance." />
      <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <div className={`${subCard} space-y-5 p-5 sm:p-6`}>
          <ChainPicker value={chain} onChange={(c) => { setChain(c); setQuote(null); setTin(''); setTout(''); }} />
          {!chain.vault && <p className="text-[12px] text-[#ff9b86]">The vault is not deployed on {chain.name} yet.</p>}
          <div>
            <span className={fieldLabel}>You pay</span>
            <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
              <input inputMode="decimal" className="min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-[#746d89]" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount to pay" />
              <div className="w-[130px]"><TokenPicker chain={chain} value={inMeta?.address ?? ''} onChange={setTin} options={options} /></div>
            </div>
            {inMeta && <p className="mt-2 text-[10px] text-[#8b8499]">In vault: {formatAmount(have, inMeta.decimals)} {inMeta.symbol}{have > 0n && <button className="ml-2 underline" onClick={() => setAmount(formatAmount(have, inMeta.decimals, 18))}>Max</button>}</p>}
          </div>
          <div className="flex justify-center"><button aria-label="Swap direction" onClick={() => { setTin(outMeta?.address ?? ''); setTout(inMeta?.address ?? ''); setQuote(null); }} className="grid size-10 place-items-center rounded-full border border-white/[.12] bg-white/[.04] text-[#cfc8e4] transition hover:rotate-180 hover:bg-white/[.09]"><ArrowDownUp size={16} /></button></div>
          <div>
            <span className={fieldLabel}>You receive (at least)</span>
            <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
              <span className="min-w-0 flex-1 truncate text-xl text-[#e9e4f5]">{fresh && outMeta ? formatAmount(fresh.minOut, outMeta.decimals) : <span className="text-[#746d89]">—</span>}</span>
              <div className="w-[130px]"><TokenPicker chain={chain} value={outMeta?.address ?? ''} onChange={setTout} options={options} /></div>
            </div>
          </div>
          <div><span className={fieldLabel}>Slippage</span><div className="flex gap-2">{SLIPPAGE.map((s) => <button key={s} onClick={() => { setSlip(s); }} aria-pressed={slip === s} className={`rounded-lg border px-3.5 py-2 text-[12px] font-semibold ${slip === s ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}>{s / 100}%</button>)}</div></div>
          <details className="rounded-xl border border-white/[.08] bg-white/[.02] p-3 text-[11px]"><summary className="cursor-pointer text-[#b5aecb]">Add a token by contract address</summary>
            <div className="mt-3 flex gap-2"><input className={inputClass} placeholder="0x…" value={newTok} onChange={(e) => setNewTok(e.target.value)} spellCheck={false} /><button className={secondaryBtn} disabled={!isAddress(newTok.trim(), { strict: false })} onClick={() => void addToken()}><Plus size={15} />Add</button></div>
            {tokErr && <p className="mt-2 text-[#ff9b86]">{tokErr}</p>}
          </details>
        </div>
        <div className={`${subCard} space-y-5 p-5 sm:p-6`}>
          <Options fee={fee} setFee={setFee} via={via} setVia={setVia} ledger={stark.configured} />
          <div className="space-y-2.5 border-t border-white/[.08] pt-4">
            <DetailRow label="Quote" value={fresh ? `Valid for ${left}s` : quote && quote.key === key ? 'Expired, refresh it' : 'Not requested'} />
            <DetailRow label="Minimum received" value={fresh && outMeta ? `${formatAmount(fresh.minOut, outMeta.decimals)} ${outMeta.symbol}` : '—'} />
            <DetailRow label="Orders expire" value="1 hour after signing" />
          </div>
          {quoting.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{quoting.error}</p>}
          {send.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{send.error}</p>}
          {send.done && <div className="flex items-start gap-3 text-[#a3f0a3]"><SuccessMark /><p className="text-[12px] text-[#e9e4f5]">{send.done.message}</p></div>}
          {quoting.busy ? <Progress step="Asking for a route" /> : send.busy ? <Progress step={send.step} /> : fresh ? (
            <button className={primaryBtn + ' w-full'} disabled={parsed === null || parsed > have} onClick={() => { send.reset(); void submit(); }}>{parsed !== null && parsed > have ? 'More than your vault balance' : 'Sign and send'}</button>
          ) : (
            <button className={primaryBtn + ' w-full'} disabled={!chain.vault || parsed === null || parsed === 0n} onClick={() => { send.reset(); void getQuote(); }}>{quote && quote.key === key ? 'Refresh quote' : 'Get quote'}</button>
          )}
          <p className="text-[10px] leading-5 text-[#7d768f]">You sign the exact route, minimum output and fee. A relayer cannot change any of them.</p>
        </div>
      </div>
    </div>
  );
}
