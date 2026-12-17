import { feeFor, feeNote, relayGate, useFeeQuote } from './feeQuote';
import { useMemo, useState } from 'react';
import type { EvmChainInfo } from '../../lib/evmChains';
import type { Address } from 'viem';
import { formatAmount, parseAmount } from '../../lib/vault/format';
import { minWithSlippage, quoteAddLiquidity, quoteRemoveLiquidity } from '../../lib/vault/pools';
import { RELAYER_FEE_BPS, signAddLiquidity, signClaimFees, signRemoveLiquidity } from '../../lib/vault/trade';
import { sendSigned, useAction, type Delivery } from './actions';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { useWalletClient } from './data';
import { Done, Options } from './Dialogs';
import type { Market } from './markets';
import { DetailRow, Modal, Progress, TokenLogo, fieldLabel, inputClass, primaryBtn } from './kit';

const SLIPPAGE_BPS = 100; // 1% room for the pool moving while the order waits for a relayer

const pairName = (m: Market) => `${m.meta0.symbol} / ${m.meta1.symbol}`;

function useSend(ctx: AppCtx) {
  const { chain, account, view, link, stark } = ctx;
  const a = useAction();
  const getWallet = useWalletClient(link, chain);
  const fee = RELAYER_FEE_BPS;
  const quote = useFeeQuote(chain, view);
  const [via, setVia] = useState<Delivery>('feed');
  const [picked, setPicked] = useState(false);
  const finish = (market: Market | null) => { view.refresh(); ctx.markets.refresh(); if (market) ctx.markets.remember(market.pool.token0, market.pool.token1); };
  return { a, getWallet, fee, quote, via, setVia, picked, setPicked, finish, env: (step: (s: string) => void) => ({ chain, account: account!, view, link, stark, getWallet, step }) };
}

function Head({ m, chain }: { m: Market; chain: EvmChainInfo }) {
  return <div className="flex items-center gap-3"><TokenLogo symbol={m.meta0.symbol} address={m.meta0.address} chain={chain} size={28} /><TokenLogo symbol={m.meta1.symbol} address={m.meta1.address} chain={chain} size={28} /><span className="np-display text-lg font-semibold">{pairName(m)}</span></div>;
}

export function AddLiquidityDialog({ ctx, market: m, onClose }: { ctx: AppCtx; market: Market; onClose: () => void }) {
  const { chain, account, link, stark } = ctx;
  const s = useSend(ctx);
  const [text, setText] = useState('');
  const amount0 = parseAmount(text, m.meta0.decimals);
  // The other side follows the pool ratio, rounded up so the signed cap always covers it.
  const need1 = amount0 === null ? null : (amount0 * m.pool.reserve1 + m.pool.reserve0 - 1n) / m.pool.reserve0;
  const q = useMemo(() => (amount0 !== null && need1 !== null ? quoteAddLiquidity(m.pool, amount0, need1) : null), [m.pool, amount0, need1]);
  const gate = relayGate(s.quote, s.via, m.pool.token0 as Address, m.meta0.decimals, m.meta0.symbol, amount0);
  const short = amount0 !== null && need1 !== null && (amount0 > m.bal0 || need1 > m.bal1);

  const submit = () => s.a.run(async (step) => {
    if (!account || !chain.vault || amount0 === null || need1 === null || !q || q.shares === 0n) throw new Error('Enter an amount.');
    step('Signing with your ML-DSA key');
    const signed = signAddLiquidity({ account, chainId: chain.chainId, vault: chain.vault, feeBps: s.fee, feeOf: feeFor(s.quote, s.via) }, {
      token0: m.pool.token0 as Address, token1: m.pool.token1 as Address, amount0Max: amount0, amount1Max: need1, minShares: minWithSlippage(q.shares, SLIPPAGE_BPS),
    });
    const done = await sendSigned(s.env(step), s.via, signed, s.fee);
    s.finish(m);
    return done;
  });

  return (
    <Modal title="Add liquidity" subtitle="Deposit both tokens from your vault balance at the pool's current price." onClose={onClose} locked={s.a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : s.a.done ? <Done done={s.a.done} chain={chain} onClose={onClose} /> : (
        <div className="space-y-5">
          <Head m={m} chain={chain} />
          <div>
            <span className={fieldLabel}>{m.meta0.symbol} to add</span>
            <input inputMode="decimal" className={inputClass} placeholder="0.0" value={text} onChange={(e) => setText(e.target.value)} aria-label={`${m.meta0.symbol} amount`} />
            <p className="mt-2 text-[10px] text-[#8b8499]">In ledger: {formatAmount(m.bal0, m.meta0.decimals)} {m.meta0.symbol} · {formatAmount(m.bal1, m.meta1.decimals)} {m.meta1.symbol}</p>
          </div>
          <div className="space-y-2.5 rounded-xl border border-white/[.08] bg-white/[.025] p-3.5">
            <DetailRow label={`${m.meta1.symbol} needed`} value={need1 === null ? '—' : `${formatAmount(need1, m.meta1.decimals)} ${m.meta1.symbol}`} />
            <DetailRow label="You receive" value={q && q.shares > 0n ? `${formatAmount(q.shares, 18)} pool shares` : '—'} />
            <DetailRow label="Fee share" value="30% of each swap fee, shared by all liquidity providers" />
          </div>
          <p className="text-[10px] leading-5 text-[#8b8499]">Liquidity earns fees but carries price risk. If the price moves, you can end up with more of the cheaper token than you put in.</p>
          <Options via={s.via} setVia={s.setVia} gate={gate} picked={s.picked} setPicked={s.setPicked} ledger={stark.configured} note={feeNote(s.quote, m.pool.token0 as Address, m.meta0.symbol, m.meta0.decimals, amount0)} />
          {short && <p className="text-[12px] text-[#ff9b86]">More than your ledger balance. Deposit first.</p>}
          {s.a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{s.a.error}</p>}
          {s.a.busy ? <Progress step={s.a.step} /> : !s.picked ? null : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || !q || q.shares === 0n || short || gate.tooSmall || (s.via === 'self' && !link.address)} onClick={() => void submit()}>Sign and send</button>}
        </div>
      )}
    </Modal>
  );
}

export function RemoveLiquidityDialog({ ctx, market: m, onClose }: { ctx: AppCtx; market: Market; onClose: () => void }) {
  const { chain, account, link, stark } = ctx;
  const s = useSend(ctx);
  const [pct, setPct] = useState(100);
  const shares = (m.shares * BigInt(pct)) / 100n;
  const out = quoteRemoveLiquidity(m.pool, shares);
  const side0 = out.out0 > 0n;
  const gate = side0 ? relayGate(s.quote, s.via, m.pool.token0 as Address, m.meta0.decimals, m.meta0.symbol, out.out0) : relayGate(s.quote, s.via, m.pool.token1 as Address, m.meta1.decimals, m.meta1.symbol, out.out1);

  const submit = () => s.a.run(async (step) => {
    if (!account || !chain.vault || shares === 0n) throw new Error('You have no shares to remove.');
    step('Signing with your ML-DSA key');
    const feeSide = out.out0 > 0n ? 0 : 1;
    const signed = signRemoveLiquidity({ account, chainId: chain.chainId, vault: chain.vault, feeBps: s.fee, feeOf: feeFor(s.quote, s.via) }, {
      token0: m.pool.token0 as Address, token1: m.pool.token1 as Address, shares,
      min0: minWithSlippage(out.out0, SLIPPAGE_BPS), min1: minWithSlippage(out.out1, SLIPPAGE_BPS), feeSide, expectedFeeSide: feeSide === 0 ? out.out0 : out.out1,
    });
    const done = await sendSigned(s.env(step), s.via, signed, s.fee);
    s.finish(m);
    return done;
  });

  return (
    <Modal title="Remove liquidity" subtitle="Burn pool shares and get both tokens back in your vault balance." onClose={onClose} locked={s.a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : s.a.done ? <Done done={s.a.done} chain={chain} onClose={onClose} /> : (
        <div className="space-y-5">
          <Head m={m} chain={chain} />
          <div>
            <span className={fieldLabel}>Amount to remove</span>
            <div className="grid grid-cols-4 gap-2">{[25, 50, 75, 100].map((p) => <button key={p} type="button" aria-pressed={pct === p} onClick={() => setPct(p)} className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${pct === p ? 'border-[#a78bfa] bg-[#a78bfa]/15' : 'border-white/[.1] bg-white/[.03]'}`}>{p}%</button>)}</div>
          </div>
          <div className="space-y-2.5 rounded-xl border border-white/[.08] bg-white/[.025] p-3.5">
            <DetailRow label="You receive" value={`${formatAmount(out.out0, m.meta0.decimals)} ${m.meta0.symbol}`} />
            <DetailRow label="" value={`${formatAmount(out.out1, m.meta1.decimals)} ${m.meta1.symbol}`} />
          </div>
          <Options via={s.via} setVia={s.setVia} gate={gate} picked={s.picked} setPicked={s.setPicked} ledger={stark.configured} note={out.out0 > 0n ? feeNote(s.quote, m.pool.token0 as Address, m.meta0.symbol, m.meta0.decimals, out.out0) : feeNote(s.quote, m.pool.token1 as Address, m.meta1.symbol, m.meta1.decimals, out.out1)} />
          <p className="text-[10px] leading-5 text-[#8b8499]">The relayer fee is taken out of what you receive, so you do not need a separate balance for it.</p>
          {s.a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{s.a.error}</p>}
          {s.a.busy ? <Progress step={s.a.step} /> : !s.picked ? null : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || shares === 0n || gate.tooSmall || (s.via === 'self' && !link.address)} onClick={() => void submit()}>Sign and send</button>}
        </div>
      )}
    </Modal>
  );
}

export function ClaimFeesDialog({ ctx, market: m, onClose }: { ctx: AppCtx; market: Market; onClose: () => void }) {
  const { chain, account, stark } = ctx;
  const s = useSend(ctx);
  const gate = m.pool.owed0 >= m.pool.owed1 ? relayGate(s.quote, s.via, m.pool.token0 as Address, m.meta0.decimals, m.meta0.symbol, m.pool.owed0) : relayGate(s.quote, s.via, m.pool.token1 as Address, m.meta1.decimals, m.meta1.symbol, m.pool.owed1);
  const submit = () => s.a.run(async (step) => {
    if (!account || !chain.vault) throw new Error('Unlock your account first.');
    const feeSide = m.pool.owed0 >= m.pool.owed1 ? 0 : 1;
    step('Signing with your ML-DSA key');
    const signed = signClaimFees({ account, chainId: chain.chainId, vault: chain.vault, feeBps: s.fee, feeOf: feeFor(s.quote, s.via) }, {
      token0: m.pool.token0 as Address, token1: m.pool.token1 as Address, feeSide, expectedFeeSide: feeSide === 0 ? m.pool.owed0 : m.pool.owed1,
    });
    const done = await sendSigned(s.env(step), s.via, signed, s.fee);
    s.finish(m);
    return done;
  });
  return (
    <Modal title="Claim creator fees" subtitle="You created this market, so you earn 10% of its swap fees." onClose={onClose} locked={s.a.busy}>
      {!account ? <AccountGate ctx={ctx} title="Unlock first" /> : s.a.done ? <Done done={s.a.done} chain={chain} onClose={onClose} /> : (
        <div className="space-y-5">
          <Head m={m} chain={chain} />
          <div className="space-y-2.5 rounded-xl border border-white/[.08] bg-white/[.025] p-3.5">
            <DetailRow label="Unclaimed" value={`${formatAmount(m.pool.owed0, m.meta0.decimals)} ${m.meta0.symbol}`} />
            <DetailRow label="" value={`${formatAmount(m.pool.owed1, m.meta1.decimals)} ${m.meta1.symbol}`} />
          </div>
          <Options via={s.via} setVia={s.setVia} gate={gate} picked={s.picked} setPicked={s.setPicked} ledger={stark.configured} note={m.pool.owed0 >= m.pool.owed1 ? feeNote(s.quote, m.pool.token0 as Address, m.meta0.symbol, m.meta0.decimals, m.pool.owed0) : feeNote(s.quote, m.pool.token1 as Address, m.meta1.symbol, m.meta1.decimals, m.pool.owed1)} />
          {s.a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{s.a.error}</p>}
          {s.a.busy ? <Progress step={s.a.step} /> : !s.picked ? null : <button className={primaryBtn + ' w-full'} disabled={!chain.vault || gate.tooSmall || (m.pool.owed0 === 0n && m.pool.owed1 === 0n)} onClick={() => void submit()}>Sign and send</button>}
        </div>
      )}
    </Modal>
  );
}
