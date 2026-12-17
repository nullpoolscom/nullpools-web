import { useFeeQuote } from './feeQuote';
import { useEffect, useMemo, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { MIN_PRICE_LIQUIDITY_USD, matchingAmount, priceAddressFor, toInputString } from '../../lib/market/dexscreener';
import { useTokenLookup } from '../../lib/market/useTokenInfo';
import { formatAmount, parseAmount } from '../../lib/vault/format';
import { initialShares, MINIMUM_LIQUIDITY, readPool, sortTokens } from '../../lib/vault/pools';
import { RELAYER_FEE_BPS, signCreateMarket } from '../../lib/vault/trade';
import { sendSigned, useAction, type Delivery } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Done, Options } from './Dialogs';
import { ChainPicker, DetailRow, Modal, NotDeployed, Progress, TokenPicker, fieldLabel, inputClass, primaryBtn, secondaryBtn, warnBox } from './kit';

export default function CreateMarketDialog({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const [a, setA] = useState<string>(view.tokens[0]?.address ?? '');
  const [b, setB] = useState<string>(view.tokens[1]?.address ?? '');
  const [amtA, setAmtA] = useState('');
  const [amtB, setAmtB] = useState('');
  const fee = RELAYER_FEE_BPS;
  const quote = useFeeQuote(chain, view);
  const [via, setVia] = useState<Delivery>('feed');
  const [exists, setExists] = useState<boolean | null>(null);
  const [newTok, setNewTok] = useState('');
  const [tokErr, setTokErr] = useState<string | null>(null);
  const run = useAction();
  const getWallet = useWalletClient(link, chain);

  const options = useMemo(() => view.tokens.map((t) => ({ address: t.address, symbol: t.symbol })), [view.tokens]);
  const metaA = view.tokens.find((t) => t.address.toLowerCase() === a.toLowerCase()) ?? view.tokens[0];
  const metaB = view.tokens.find((t) => t.address.toLowerCase() === b.toLowerCase()) ?? view.tokens.find((t) => t !== metaA) ?? view.tokens[1];
  const parsedA = metaA ? parseAmount(amtA, metaA.decimals) : null;
  const parsedB = metaB ? parseAmount(amtB, metaB.decimals) : null;
  const haveA = metaA ? view.vault[metaA.address.toLowerCase()] ?? 0n : 0n;
  const haveB = metaB ? view.vault[metaB.address.toLowerCase()] ?? 0n : 0n;
  const same = metaA && metaB && metaA.address.toLowerCase() === metaB.address.toLowerCase();
  const short = (parsedA !== null && parsedA > haveA) || (parsedB !== null && parsedB > haveB);

  // Market prices (DexScreener) fill the other side with the same USD value. Either amount can still be edited by hand.
  const infoA = useTokenLookup(chain.id, priceAddressFor(chain.chainId, chain.nativeSymbol, metaA, view.tokens));
  const infoB = useTokenLookup(chain.id, priceAddressFor(chain.chainId, chain.nativeSymbol, metaB, view.tokens));
  const pA = infoA?.status === 'ok' ? infoA.info.priceUsd : null;
  const pB = infoB?.status === 'ok' ? infoB.info.priceUsd : null;
  const [edited, setEdited] = useState<'A' | 'B' | null>(null);
  const [auto, setAuto] = useState(false);
  const fillB = (v: string) => { const m = metaB ? matchingAmount(Number(v), pA, pB) : null; if (m !== null && metaB) { setAmtB(toInputString(m, metaB.decimals)); setAuto(true); } else if (auto && v.trim() === '') { setAmtB(''); setAuto(false); } };
  const fillA = (v: string) => { const m = metaA ? matchingAmount(Number(v), pB, pA) : null; if (m !== null && metaA) { setAmtA(toInputString(m, metaA.decimals)); setAuto(true); } else if (auto && v.trim() === '') { setAmtA(''); setAuto(false); } };
  const typeA = (v: string) => { setAmtA(v); setEdited('A'); fillB(v); };
  const typeB = (v: string) => { setAmtB(v); setEdited('B'); fillA(v); };
  useEffect(() => { if (edited === 'A') fillB(amtA); else if (edited === 'B') fillA(amtB); }, [pA, pB]); // eslint-disable-line react-hooks/exhaustive-deps
  const priced = !!pA && !!pB;
  const priceNote = (() => {
    if (!metaA || !metaB || same) return null;
    if (pA && pB) return edited ? `The other side is filled for equal USD value from DexScreener prices (pairs with at least $${MIN_PRICE_LIQUIDITY_USD.toLocaleString('en-US')} liquidity). Edit either amount to set your own price.` : 'Enter one amount and the other fills in for equal USD value. You can edit either one.';
    if (infoA === undefined || infoB === undefined) return 'Checking market prices…';
    if (infoA?.status === 'error' || infoB?.status === 'error') return 'The price service did not answer, so this market cannot be checked yet. Try again in a moment.';
    const missing = [!pA ? metaA.symbol : null, !pB ? metaB.symbol : null].filter(Boolean).join(' and ');
    return `No market price for ${missing}. A market can only be created for tokens that have a pair with at least $${MIN_PRICE_LIQUIDITY_USD.toLocaleString('en-US')} liquidity.`;
  })();

  // Does this pair already have a market? Then adding liquidity is the right action.
  useEffect(() => {
    setExists(null);
    const pub = publicClientFor(chain);
    if (!pub || !chain.vault || !metaA || !metaB || same) return;
    let live = true;
    readPool(pub, chain.vault, metaA.address as Address, metaB.address as Address).then((p) => { if (live) setExists(p !== null); }).catch(() => { if (live) setExists(null); });
    return () => { live = false; };
  }, [chain, metaA?.address, metaB?.address, same]); // eslint-disable-line react-hooks/exhaustive-deps

  const price = metaA && metaB && parsedA !== null && parsedB !== null ? (Number(parsedB) / 10 ** metaB.decimals) / (Number(parsedA) / 10 ** metaA.decimals) : null;
  const sorted = metaA && metaB ? (metaA.address.toLowerCase() < metaB.address.toLowerCase() ? [metaA, metaB] as const : [metaB, metaA] as const) : null;
  const shares = parsedA !== null && parsedB !== null ? initialShares(parsedA, parsedB) : 0n;

  const addToken = async () => {
    setTokErr(null);
    try { await view.addToken(newTok.trim()); setNewTok(''); } catch (e) { setTokErr(e instanceof Error ? e.message.split('\n')[0] ?? 'Not a token on this chain.' : 'Not a token on this chain.'); }
  };

  const submit = () => run.run(async (step) => {
    if (!priced) throw new Error('Both tokens need a market price before a market can be created.');
    if (!account || !chain.vault || !metaA || !metaB || parsedA === null || parsedB === null || same) throw new Error('Pick two different tokens and enter both amounts.');
    const [t0, t1] = sortTokens(metaA.address as Address, metaB.address as Address);
    const aIsT0 = t0.toLowerCase() === metaA.address.toLowerCase();
    step('Signing with your ML-DSA key');
    const signed = signCreateMarket({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee, feeOf: quote.feeOf }, {
      token0: t0, token1: t1, amount0: aIsT0 ? parsedA : parsedB, amount1: aIsT0 ? parsedB : parsedA,
    });
    const done = await sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
    ctx.markets.remember(t0, t1);
    return done;
  });

  const amountField = (label: string, meta: typeof metaA, value: string, set: (v: string) => void, tok: string, setTok: (v: string) => void, have: bigint, other?: string) => (
    <div>
      <span className={fieldLabel}>{label}</span>
      <div className="flex items-center gap-3 rounded-xl border border-white/[.11] bg-[#100d20]/70 p-2 pl-4">
        <input inputMode="decimal" className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-[#746d89]" placeholder="0.0" value={value} onChange={(e) => set(e.target.value)} aria-label={`${label} amount`} />
        <div className="w-[130px]"><TokenPicker chain={chain} value={tok} onChange={setTok} options={other ? options.filter((o) => o.address.toLowerCase() !== other.toLowerCase()) : options} /></div>
      </div>
      {meta && <p className="mt-2 text-[10px] text-[#8b8499]">In vault: {formatAmount(have, meta.decimals)} {meta.symbol}</p>}
    </div>
  );

  return (
    <Modal title="Create market" subtitle="Open a market for any token pair. You set the starting price with the two amounts you deposit." onClose={onClose} locked={run.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : run.done ? <Done done={run.done} chain={chain} onClose={onClose} /> : (
        <div className="space-y-5">
          <ChainPicker value={chain} onChange={(c) => { setChain(c); setA(''); setB(''); }} />
          {(!chain.vault || ctx.activation.of(chain) === 'inactive') && <NotDeployed ctx={ctx} onClose={onClose} />}
          {amountField('First token', metaA, amtA, typeA, metaA?.address ?? '', setA, haveA, metaB?.address)}
          {amountField('Second token', metaB, amtB, typeB, metaB?.address ?? '', setB, haveB, metaA?.address)}
          {priceNote && <p className="text-[11px] leading-5 text-[#8b8499]">{priceNote}</p>}
          <details className="rounded-xl border border-white/[.08] bg-white/[.02] p-3 text-[11px]"><summary className="cursor-pointer text-[#b5aecb]">Token not in the list? Add it by contract address</summary>
            <div className="mt-3 flex gap-2"><input className={inputClass} placeholder="0x…" value={newTok} onChange={(e) => setNewTok(e.target.value)} spellCheck={false} /><button className={secondaryBtn} disabled={!isAddress(newTok.trim(), { strict: false })} onClick={() => void addToken()}>Add</button></div>
            {tokErr && <p className="mt-2 text-[#ff9b86]">{tokErr}</p>}
          </details>
          <div className="space-y-2.5 rounded-xl border border-white/[.08] bg-white/[.025] p-3.5">
            <DetailRow label="Starting price" value={price !== null && metaA && metaB && Number.isFinite(price) ? `1 ${metaA.symbol} = ${price >= 1000 ? price.toLocaleString('en-US', { maximumFractionDigits: 2 }) : price.toPrecision(4)} ${metaB.symbol}` : '—'} />
            <DetailRow label="Your pool shares" value={shares > MINIMUM_LIQUIDITY ? formatAmount(shares - MINIMUM_LIQUIDITY, 18) : '—'} />
            <DetailRow label="Your creator fee" value="50% of every swap fee, forever" />
            {sorted && <DetailRow label="Pool pair" value={`${sorted[0].symbol} / ${sorted[1].symbol}`} />}
          </div>
          <p className={warnBox}>You set the price. If it is far from the real market, traders will buy the cheap side from you until it lines up, and you lose the difference. The first {MINIMUM_LIQUIDITY.toString()} shares are locked in the pool for good.</p>
          {exists && <p className="text-[12px] text-[#ffb49b]">A market for this pair already exists on {chain.name}. Open it under Shadow markets and add liquidity instead.</p>}
          {same && <p className="text-[12px] text-[#ff9b86]">Pick two different tokens.</p>}
          <Options via={via} setVia={setVia} ledger={stark.configured} />
          {short && <p className="text-[12px] text-[#ff9b86]">More than your vault balance. Deposit first.</p>}
          {run.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{run.error}</p>}
          {run.busy ? <Progress step={run.step} /> : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || !!same || !priced || exists === true || parsedA === null || parsedB === null || short || shares <= MINIMUM_LIQUIDITY || (via === 'self' && !link.address)} onClick={() => void submit()}>Sign and create market</button>}
        </div>
      )}
    </Modal>
  );
}
