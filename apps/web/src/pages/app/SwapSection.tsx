import { feeFor, feeNote, relayGate, useFeeQuote } from './feeQuote';
import { ArrowDownUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';
import { requestSwapQuote, type SwapQuote } from '../../lib/vault/api';
import { formatAmount, parseAmount } from '../../lib/vault/format';
import { minWithSlippage, readPool, swapQuoteFor, type Pool } from '../../lib/vault/pools';
import { RELAYER_FEE_BPS, signPoolSwap, signSwap } from '../../lib/vault/trade';
import { sendSigned, useAction, type Delivery } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Options } from './Dialogs';
import { BalanceLine, ChainPicker, DetailRow, NotDeployed, PageTitle, Progress, SuccessMark, TokenPicker, fieldLabel, primaryBtn, subCard, noticeError, noticeWarn } from './kit';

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
  const [picked, setPicked] = useState(false);
  const [quote, setQuote] = useState<{ q: SwapQuote; at: number; key: string } | null>(null);
  const [left, setLeft] = useState(0);
  const [pool, setPool] = useState<Pool | null>(null);
  const [route, setRoute] = useState<'pool' | 'agg'>('pool');
  /** The order that was just sent. Its button stays off until the amount, pair or slippage changes, so one click cannot become two orders. */
  const [sentKey, setSentKey] = useState<string | null>(null);
  const quoting = useAction();
  const send = useAction();
  const getWallet = useWalletClient(link, chain);

  const options = useMemo(() => view.tokens.map((t) => ({ address: t.address, symbol: t.symbol })), [view.tokens]);
  const inMeta = view.tokens.find((t) => t.address.toLowerCase() === tin.toLowerCase()) ?? view.tokens[0];
  const outMeta = view.tokens.find((t) => t.address.toLowerCase() === tout.toLowerCase()) ?? view.tokens.find((t) => t !== inMeta);
  const parsed = inMeta ? parseAmount(amount, inMeta.decimals) : null;
  const have = inMeta ? view.vault[inMeta.address.toLowerCase()] ?? 0n : 0n;
  const gate = inMeta ? relayGate(feeQ, via, inMeta.address as Address, inMeta.decimals, inMeta.symbol, parsed) : undefined;
  const key = `${chain.chainId}:${inMeta?.address}:${outMeta?.address}:${amount}:${slip}`;
  const fresh = quote && quote.key === key && left > 0 ? quote.q : null;

  // A pair opened from Shadow pools arrives through sessionStorage.
  useEffect(() => {
    try {
      const v = window.sessionStorage.getItem('np-swap-pair');
      if (!v) return;
      window.sessionStorage.removeItem('np-swap-pair');
      const [x, y] = v.split(',');
      if (x && y) {
        setTin(x); setTout(y);
        // The chain's token list was read before these tokens were saved, so add them here or the page falls back to another token.
        for (const t of [x, y]) void view.addToken(t).catch(() => undefined);
      }
    } catch { /* optional */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Is there a Nullpools pool for this pair on this chain?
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
    if (!live) throw new Error('This pool no longer exists.');
    const net = swapQuoteFor(live, inMeta.address as Address, parsed).net;
    if (net === 0n) throw new Error('The amount is too small for this pool.');
    step('Signing with your ML-DSA key');
    const signed = signPoolSwap({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: feeFor(feeQ, via) }, { tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, minOut: minWithSlippage(net, slip) });
    const done = await sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
    setSentKey(key);
    return done;
  });

  const submit = () => send.run(async (step) => {
    if (!account || !chain.vault || !inMeta || !outMeta || parsed === null || !fresh) throw new Error('Get a fresh quote first.');
    step('Signing with your ML-DSA key');
    const signed = signSwap({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: feeFor(feeQ, via) }, { tokenIn: inMeta.address as Address, tokenOut: outMeta.address as Address, amountIn: parsed, minOut: fresh.minOut, route: { target: fresh.target, data: fresh.data } });
    const done = await sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
    setSentKey(key);
    setQuote(null);
    return done;
  });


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
              <div className="w-[130px]"><TokenPicker chain={chain} value={inMeta?.address ?? ''} onChange={(t) => { setTin(t); setQuote(null); }} options={options.filter((o) => o.address.toLowerCase() !== outMeta?.address.toLowerCase())} onImport={view.addToken} /></div>
            </div>
            {inMeta && <BalanceLine have={have} decimals={inMeta.decimals} symbol={inMeta.symbol} onPick={setAmount} />}
          </div>
          <div className="flex justify-center"><button aria-label="Swap direction" onClick={() => { setTin(outMeta?.address ?? ''); setTout(inMeta?.address ?? ''); setQuote(null); }} className="grid size-10 place-items-center rounded-full border border-white/[.12] bg-white/[.04] text-[#cfc8e4] transition hover:rotate-180 hover:bg-white/[.09]"><ArrowDownUp size={16} /></button></div>
          <div>
            <span className={fieldLabel}>You receive (at least)</span>
            <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
              <span className="min-w-0 flex-1 truncate text-xl text-[#e9e4f5]">{usePool && poolQuote && outMeta ? formatAmount(minWithSlippage(poolQuote.net, slip), outMeta.decimals) : !usePool && fresh && outMeta ? formatAmount(fresh.minOut, outMeta.decimals) : <span className="text-[#746d89]">—</span>}</span>
              <div className="w-[130px]"><TokenPicker chain={chain} value={outMeta?.address ?? ''} onChange={(t) => { setTout(t); setQuote(null); }} options={options.filter((o) => o.address.toLowerCase() !== inMeta?.address.toLowerCase())} onImport={view.addToken} /></div>
            </div>
          </div>
          <div><span className={fieldLabel}>Slippage</span><div className="flex gap-2">{SLIPPAGE.map((s) => <button key={s} onClick={() => { setSlip(s); }} aria-pressed={slip === s} className={`rounded-lg border px-3.5 py-2 text-[12px] font-semibold ${slip === s ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}>{s / 100}%</button>)}</div></div>
          {pool && (
            <div><span className={fieldLabel}>Route</span>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" aria-pressed={route === 'pool'} onClick={() => setRoute('pool')} className={`rounded-xl border px-3 py-2.5 text-left ${route === 'pool' ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}><span className="block text-[12px] font-semibold">Nullpools pool</span><span className="block text-[10px] text-[#8b8499]">{poolQuote && outMeta ? `${formatAmount(poolQuote.net, outMeta.decimals)} ${outMeta.symbol} · 1% fee` : 'Enter an amount'}</span></button>
                <button type="button" aria-pressed={route === 'agg'} onClick={() => setRoute('agg')} className={`rounded-xl border px-3 py-2.5 text-left ${route === 'agg' ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}><span className="block text-[12px] font-semibold">Aggregator</span><span className="block text-[10px] text-[#8b8499]">Best price across other venues</span></button>
              </div>
              {poolQuote && poolQuote.impactBps >= 100n && route === 'pool' && (
                <div className={`mt-3 ${poolQuote.impactBps >= 500n ? noticeError : noticeWarn}`}>
                  <b>Poor price on this pool.</b> This swap would move its price by {(Number(poolQuote.impactBps) / 100).toFixed(1)}%, so you would get noticeably less than the market rate. The aggregator searches other exchanges and usually gives a better price for this size.{' '}
                  <button type="button" className="mt-2 block font-bold underline underline-offset-4" onClick={() => { setRoute('agg'); setQuote(null); }}>Use the aggregator</button>
                </div>
              )}
            </div>
          )}
        </div>
        <div className={`${subCard} space-y-5 p-5 sm:p-6`}>
          <Options via={via} setVia={setVia} gate={gate} picked={picked} setPicked={setPicked} ledger={stark.configured} note={inMeta ? feeNote(feeQ, inMeta.address as Address, inMeta.symbol, inMeta.decimals, parsed) : null} />
          <div className="space-y-2.5 border-t border-white/[.08] pt-4">
            {usePool ? (
              <>
                <DetailRow label="Route" value="Nullpools pool" />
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
          {quoting.error && <p role="alert" className={noticeError}>{quoting.error}</p>}
          {send.error && <p role="alert" className={noticeError}>{send.error}</p>}
          {send.done && <div className="flex items-start gap-3 text-[#a3f0a3]"><SuccessMark /><p className="text-[12px] text-[#e9e4f5]">{send.done.message}</p></div>}
          {!picked ? null : usePool ? (send.busy ? <Progress step={send.step} /> : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || parsed === null || parsed === 0n || parsed > have || !!gate?.tooSmall || !poolQuote || poolQuote.net === 0n || sentKey === key} onClick={() => { send.reset(); void submitPool(); }}>{parsed !== null && parsed > have ? 'More than your ledger balance' : 'Sign and send'}</button>) : quoting.busy ? <Progress step="Asking for a route" /> : send.busy ? <Progress step={send.step} /> : fresh ? (
            <button className={primaryBtn + ' w-full'} disabled={parsed === null || parsed > have || !!gate?.tooSmall || sentKey === key} onClick={() => { send.reset(); void submit(); }}>{parsed !== null && parsed > have ? 'More than your ledger balance' : 'Sign and send'}</button>
          ) : (
            <button className={primaryBtn + ' w-full'} disabled={!chain.vault || parsed === null || parsed === 0n || !!gate?.tooSmall} onClick={() => { send.reset(); void getQuote(); }}>{quote && quote.key === key ? 'Refresh quote' : 'Get quote'}</button>
          )}
          <p className="text-[10px] leading-5 text-[#7d768f]">You sign the exact route, minimum output and fee. A relayer cannot change any of them.</p>
        </div>
      </div>
    </div>
  );
}
