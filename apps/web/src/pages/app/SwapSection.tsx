import { feeNote, useFeeQuote } from './feeQuote';
import { ArrowDownUp, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { requestSwapQuote, type SwapQuote } from '../../lib/vault/api';
import { formatAmount, parseAmount } from '../../lib/vault/format';
import { minWithSlippage, readPool, swapQuoteFor, type Pool } from '../../lib/vault/pools';
import { RELAYER_FEE_BPS, signPoolSwap, signSwap } from '../../lib/vault/trade';
import { sendSigned, useAction, type Delivery } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Options } from './Dialogs';
import { ChainPicker, DetailRow, NotDeployed, PageTitle, Progress, SuccessMark, TokenPicker, fieldLabel, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';

const QUOTE_SECONDS = 25;
const SLIPPAGE = [50, 100, 300] as const;

export default function SwapSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const [tin, setTin] = useState('');
  const [tout, setTout] = useState('');
  const [amount, setAmount] = useState('');
  const [slip, setSlip] = useState<number>(100);
  const fee = RELAYER_FEE_BPS;
  const feeQ = useFeeQuote(chain, view);
  const [via, setVia] = useState<Delivery>('feed');
  const [quote, setQuote] = useState<{ q: SwapQuote; at: number; key: string } | null>(null);
  const [left, setLeft] = useState(0);
  const [newTok, setNewTok] = useState('');
  const [tokErr, setTokErr] = useState<string | null>(null);
  const [pool, setPool] = useState<Pool | null>(null);
  const [route, setRoute] = useState<'pool' | 'agg'>('pool');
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

  // A pair opened from Shadow markets arrives through sessionStorage.
  useEffect(() => {
    try {
      const v = window.sessionStorage.getItem('np-swap-pair');
      if (!v) return;
      window.sessionStorage.removeItem('np-swap-pair');
      const [x, y] = v.split(',');
      if (x && y) { setTin(x); setTout(y); }
    } catch { /* optional */ }
  }, []);

  // Is there a Nullpools market for this pair on this chain?
  useEffect(() => {
    setPool(null);
    const pub = publicClientFor(chain);
    if (!pub || !chain.vault || !inMeta || !outMeta || inMeta.address.toLowerCase() === outMeta.address.toLowerCase()) return;
    let live = true;
    readPool(pub, chain.vault, inMeta.address as Address, outMeta.address as Address).then((p) => { if (live) { setPool(p); if (p) setRoute('pool'); } }).catch(() => undefined);
    return () => { live = false; };
  }, [chain, inMeta?.address, outMeta?.address]); // eslint-disable-line react-hooks/exhaustive-deps

  const poolQuote = pool && inMeta && parsed !== null && parsed > 0n ? swapQuoteFor(pool, inMeta.address as Address, parsed) : null;
  const usePool = !!pool && route === 'pool';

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

  const submitPool = () => send.run(async (step) => {
    const pub = publicClientFor(chain);
    if (!account || !chain.vault || !inMeta || !outMeta || parsed === null || !pub) throw new Error('Enter an amount.');
    step('Reading the pool');
    const live = await readPool(pub, chain.vault, inMeta.address as Address, outMeta.address as Address);
    if (!live) throw new Error('This market no longer exists.');
    const net = swapQuoteFor(live, inMeta.address as Address, parsed).net;
    if (net === 0n) throw new Error('The amount is too small for this pool.');
    step('Signing with your ML-DSA key');
    const signed = signPoolSwap({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: feeQ.feeOf }, { tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, minOut: minWithSlippage(net, slip) });
    return sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
  });

  const submit = () => send.run(async (step) => {
    if (!account || !chain.vault || !inMeta || !outMeta || parsed === null || !fresh) throw new Error('Get a fresh quote first.');
    step('Signing with your ML-DSA key');
    const signed = signSwap({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: feeQ.feeOf }, { tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, minOut: fresh.minOut, route: { target: fresh.target, data: fresh.data } });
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
          {(!chain.vault || ctx.activation.of(chain) === 'inactive') && <NotDeployed ctx={ctx} />}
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
              <span className="min-w-0 flex-1 truncate text-xl text-[#e9e4f5]">{usePool && poolQuote && outMeta ? formatAmount(minWithSlippage(poolQuote.net, slip), outMeta.decimals) : !usePool && fresh && outMeta ? formatAmount(fresh.minOut, outMeta.decimals) : <span className="text-[#746d89]">—</span>}</span>
              <div className="w-[130px]"><TokenPicker chain={chain} value={outMeta?.address ?? ''} onChange={setTout} options={options} /></div>
            </div>
          </div>
          <div><span className={fieldLabel}>Slippage</span><div className="flex gap-2">{SLIPPAGE.map((s) => <button key={s} onClick={() => { setSlip(s); }} aria-pressed={slip === s} className={`rounded-lg border px-3.5 py-2 text-[12px] font-semibold ${slip === s ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}>{s / 100}%</button>)}</div></div>
          {pool && (
            <div><span className={fieldLabel}>Route</span>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={route === 'pool'} onClick={() => setRoute('pool')} className={`rounded-xl border px-3 py-2.5 text-left ${route === 'pool' ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}><span className="block text-[12px] font-semibold">Nullpools market</span><span className="block text-[10px] text-[#8b8499]">{poolQuote && outMeta ? `${formatAmount(poolQuote.net, outMeta.decimals)} ${outMeta.symbol} · 1% fee` : 'Enter an amount'}</span></button>
                <button type="button" aria-pressed={route === 'agg'} onClick={() => setRoute('agg')} className={`rounded-xl border px-3 py-2.5 text-left ${route === 'agg' ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}><span className="block text-[12px] font-semibold">Aggregator</span><span className="block text-[10px] text-[#8b8499]">Best price across other venues</span></button>
              </div>
              {poolQuote && poolQuote.impactBps >= 100n && route === 'pool' && <p className="mt-2 text-[11px] text-[#ffb49b]">Price impact {(Number(poolQuote.impactBps) / 100).toFixed(1)}%. This market is thin for this size.</p>}
            </div>
          )}
          <details className="rounded-xl border border-white/[.08] bg-white/[.02] p-3 text-[11px]"><summary className="cursor-pointer text-[#b5aecb]">Add a token by contract address</summary>
            <div className="mt-3 flex gap-2"><input className={inputClass} placeholder="0x…" value={newTok} onChange={(e) => setNewTok(e.target.value)} spellCheck={false} /><button className={secondaryBtn} disabled={!isAddress(newTok.trim(), { strict: false })} onClick={() => void addToken()}><Plus size={15} />Add</button></div>
            {tokErr && <p className="mt-2 text-[#ff9b86]">{tokErr}</p>}
          </details>
        </div>
        <div className={`${subCard} space-y-5 p-5 sm:p-6`}>
          <Options via={via} setVia={setVia} ledger={stark.configured} note={inMeta ? feeNote(feeQ, inMeta.address as Address, inMeta.symbol, inMeta.decimals, parsed) : null} />
          <div className="space-y-2.5 border-t border-white/[.08] pt-4">
            {usePool ? (
              <>
                <DetailRow label="Route" value="Nullpools market" />
                <DetailRow label="Pool fee" value={poolQuote && outMeta ? `${formatAmount(poolQuote.fee, outMeta.decimals)} ${outMeta.symbol} (1% of output)` : '1% of output'} />
                <DetailRow label="Minimum received" value={poolQuote && outMeta ? `${formatAmount(minWithSlippage(poolQuote.net, slip), outMeta.decimals)} ${outMeta.symbol}` : '—'} />
              </>
            ) : (
              <>
                <DetailRow label="Quote" value={fresh ? `Valid for ${left}s` : quote && quote.key === key ? 'Expired, refresh it' : 'Not requested'} />
                <DetailRow label="Minimum received" value={fresh && outMeta ? `${formatAmount(fresh.minOut, outMeta.decimals)} ${outMeta.symbol}` : '—'} />
              </>
            )}
            <DetailRow label="Orders expire" value="1 hour after signing" />
          </div>
          {quoting.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{quoting.error}</p>}
          {send.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{send.error}</p>}
          {send.done && <div className="flex items-start gap-3 text-[#a3f0a3]"><SuccessMark /><p className="text-[12px] text-[#e9e4f5]">{send.done.message}</p></div>}
          {usePool ? (send.busy ? <Progress step={send.step} /> : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || parsed === null || parsed === 0n || parsed > have || !poolQuote || poolQuote.net === 0n} onClick={() => { send.reset(); void submitPool(); }}>{parsed !== null && parsed > have ? 'More than your vault balance' : 'Sign and send'}</button>) : quoting.busy ? <Progress step="Asking for a route" /> : send.busy ? <Progress step={send.step} /> : fresh ? (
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
