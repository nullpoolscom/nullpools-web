import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isAddress, getAddress, type Address, type Hex } from 'viem';
import { explorerTxUrl, type EvmChainInfo } from '../../lib/evmChains';
import type { ShadowAccount } from '../../lib/mldsa/orders';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { listOrders, postOrder, requestSwapQuote, type FeedOrder, type SwapQuote } from '../../lib/vault/api';
import { cancelOnChain, depositToVault, isNonceUsed, selfRelay } from '../../lib/vault/chain';
import { formatAmount, parseAmount, shortHex } from '../../lib/vault/format';
import { relayerFeeFor, signCancel, signSwap, signWithdraw, toFeedBody, type OrderContext } from '../../lib/vault/trade';
import { cancelOrderCalldata, submitOrderCalldata, type OrderBody } from '../../lib/starknet/ledgerCodec';
import { Spin, type SignRequest } from './sidebar';
import type { StarknetLink } from '../../lib/starknet/ledgerWallet';
import { publicClientFor, useWalletClient, type VaultView, type WalletLink } from './data';
import { loadLocalOrders, saveLocalOrder } from './localOrders';

export interface PanelProps {
  chain: EvmChainInfo;
  account: ShadowAccount | null;
  view: VaultView;
  link: WalletLink;
  stark: StarknetLink;
  ask: (r: SignRequest) => void;
}

export const FEE_CHOICES = [
  { bps: 10n, label: '0.1%', hint: 'Default' },
  { bps: 30n, label: '0.3%', hint: 'Faster pickup' },
  { bps: 100n, label: '1%', hint: 'Maximum' },
] as const;

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; hash?: Hex } | null>(null);
  const run = useCallback(async (fn: (step: (s: string) => void) => Promise<{ message: string; hash?: Hex }>) => {
    setBusy(true); setError(null); setDone(null); setStep(null);
    try {
      setDone(await fn(setStep));
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Something went wrong.';
      setError(/user (rejected|denied)|rejected the request/i.test(text) ? 'You rejected the request in your wallet.' : text.split('\n')[0] ?? text);
    } finally {
      setBusy(false); setStep(null);
    }
  }, []);
  return { busy, error, step, done, run, reset: () => { setError(null); setDone(null); } };
}

function Result({ chain, a }: { chain: EvmChainInfo; a: ReturnType<typeof useAction> }) {
  const url = a.done?.hash ? explorerTxUrl(chain, a.done.hash) : null;
  return (
    <>
      {a.busy && <div className="ex-progress" role="status"><Spin /><span>{a.step ?? 'Working'}<i className="ex-dots" aria-hidden="true" /></span><em className="ex-bar" aria-hidden="true" /></div>}
      {a.error && <p className="ex-msg ex-bad" role="alert">{a.error}</p>}
      {a.done && (
        <p className="ex-msg ex-good ex-pop" role="status">
          <svg className="ex-check" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="9" /><path d="M5.5 10.5l3 3 6-6.5" /></svg>
          {a.done.message}
          {a.done.hash && (url ? <> <a href={url} target="_blank" rel="noreferrer">{shortHex(a.done.hash)}</a></> : <> {shortHex(a.done.hash)}</>)}
        </p>
      )}
    </>
  );
}

function Gate({ chain, account, children }: { chain: EvmChainInfo; account: ShadowAccount | null; children: ReactNode }) {
  if (!chain.vault) return <p className="ex-empty">The vault is not deployed on {chain.name} yet. You can still create your shadow account.</p>;
  if (!account) return <p className="ex-empty">Create or unlock your shadow account on the left first.</p>;
  return <>{children}</>;
}

function TokenSelect({ view, value, onChange, label }: { view: VaultView; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="ex-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {view.tokens.map((t) => <option key={t.address} value={t.address}>{t.symbol}</option>)}
      </select>
    </label>
  );
}

const metaOf = (view: VaultView, token: string) => view.tokens.find((t) => t.address.toLowerCase() === token.toLowerCase());
const vaultBal = (view: VaultView, token: string) => view.vault[token.toLowerCase()] ?? 0n;
const walletBal = (view: VaultView, token: string) => view.wallet[token.toLowerCase()] ?? 0n;

function FeePicker({ value, onChange }: { value: bigint; onChange: (v: bigint) => void }) {
  return (
    <div className="ex-field">
      <span>Relayer fee</span>
      <div className="ex-seg" role="radiogroup" aria-label="Relayer fee">
        {FEE_CHOICES.map((f) => (
          <button key={f.label} type="button" role="radio" aria-checked={value === f.bps} className={value === f.bps ? 'on' : ''} onClick={() => onChange(f.bps)} title={f.hint}>{f.label}</button>
        ))}
      </div>
    </div>
  );
}

/* ---------- Balances ---------- */
export function BalancesPanel({ chain, account, view }: PanelProps) {
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const add = async () => {
    setErr(null);
    try { await view.addToken(text); setText(''); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not add the token.'); }
  };
  return (
    <div className="ex-stack">
      <div className="ex-table" role="table" aria-label="Balances">
        <div className="ex-row ex-head" role="row"><span>Token</span><span>In vault</span><span>In wallet</span><span /></div>
        {view.tokens.map((t) => (
          <div className="ex-row" role="row" key={t.address}>
            <span className="ex-sym">{t.symbol}{t.address !== NATIVE_TOKEN && <small>{shortHex(t.address)}</small>}</span>
            <span>{chain.vault && account ? formatAmount(vaultBal(view, t.address), t.decimals) : '–'}</span>
            <span>{formatAmount(walletBal(view, t.address), t.decimals)}</span>
            <span>{t.address !== NATIVE_TOKEN && <button type="button" className="ex-link" onClick={() => view.removeToken(t.address)}>Remove</button>}</span>
          </div>
        ))}
      </div>
      <form className="ex-inline" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a token by contract address" spellCheck={false} aria-label="Token contract address" />
        <button className="ex-btn" type="submit" disabled={!text.trim()}>Add token</button>
      </form>
      {err && <p className="ex-msg ex-bad">{err}</p>}
      {view.error && <p className="ex-msg ex-bad">{view.error}</p>}
      <p className="ex-note">Vault balances belong to your shadow account and are the same on every device that restores it. Each chain keeps its own balances.</p>
    </div>
  );
}

/* ---------- Deposit ---------- */
export function DepositPanel({ chain, account, view, link }: PanelProps) {
  const [token, setToken] = useState<string>(NATIVE_TOKEN);
  const [amount, setAmount] = useState('');
  const a = useAction();
  const getWallet = useWalletClient(link, chain);
  const meta = metaOf(view, token) ?? view.tokens[0]!;
  const parsed = parseAmount(amount, meta.decimals);
  const enough = parsed !== null && parsed <= walletBal(view, token);
  const submit = () => a.run(async (step) => {
    const pub = publicClientFor(chain);
    if (!pub || !chain.vault || !account || parsed === null || !link.address) throw new Error('Not ready.');
    const wallet = await getWallet();
    const hash = await depositToVault(pub, wallet, { vault: chain.vault, account: account.accountId, token: meta.address, amount: parsed, owner: link.address }, step);
    setAmount(''); view.refresh();
    return { message: `Deposited ${formatAmount(parsed, meta.decimals)} ${meta.symbol}.`, hash };
  });
  return (
    <Gate chain={chain} account={account}>
      <form className="ex-stack" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <p className="ex-note">Move funds from your wallet into the vault, credited to your shadow account. This is the only step that is visibly tied to your wallet.</p>
        <TokenSelect view={view} value={token} onChange={setToken} label="Token" />
        <label className="ex-field">
          <span>Amount <button type="button" className="ex-link" onClick={() => setAmount(formatAmount(walletBal(view, token), meta.decimals, 18).replace(/,/g, ''))}>Max {formatAmount(walletBal(view, token), meta.decimals)}</button></span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" />
        </label>
        {link.address
          ? <button className="ex-btn ex-primary" type="submit" disabled={a.busy || !enough}>{a.busy ? <><Spin />Working…</> : parsed !== null && !enough ? 'Not enough in wallet' : 'Deposit'}</button>
          : <button className="ex-btn ex-primary" type="button" onClick={link.connect}>Connect wallet</button>}
        <Result chain={chain} a={a} />
      </form>
    </Gate>
  );
}

/* ---------- Submit helpers shared by swap and withdraw ---------- */
function useSubmitter(p: PanelProps) {
  const getWallet = useWalletClient(p.link, p.chain);
  const a = useAction();
  const ctxFor = (feeBps: bigint): OrderContext => ({ account: p.account!, chainId: p.chain.chainId, vault: p.chain.vault!, feeBps });
  const remember = (signed: Parameters<typeof toFeedBody>[1], feeBps: bigint) => {
    const body = toFeedBody(ctxFor(feeBps), signed) as unknown as OrderBody;
    saveLocalOrder(p.account!.accountId, {
      id: signed.digest, kind: signed.kind, chainId: p.chain.chainId, vault: p.chain.vault!, account: p.account!.accountId,
      order: body.order, relayerFee: body.order.relayerFee ?? '0', deadline: Number(body.order.deadline), createdAt: Math.floor(Date.now() / 1000), reportedTx: null,
    });
    return body;
  };
  const toFeed = (signed: Parameters<typeof toFeedBody>[1], feeBps: bigint) => a.run(async () => {
    const body = remember(signed, feeBps);
    const order = await postOrder(body as unknown as Record<string, unknown>);
    p.view.refresh();
    return { message: `Signed and sent to the relayer feed (${shortHex(order.id)}). It runs as soon as a relayer picks it up.` };
  });
  const toLedger = (signed: Parameters<typeof toFeedBody>[1], feeBps: bigint) => a.run(async (step) => {
    if (!p.stark.configured) throw new Error('The Starknet ledger is not deployed yet. Use the relayer feed instead.');
    const body = remember(signed, feeBps);
    const calldata = submitOrderCalldata(body);
    step('Confirm in your Starknet wallet');
    const hash = await p.stark.post('submit_order', calldata);
    p.view.refresh();
    return { message: `Posted to the Starknet ledger (${shortHex(hash)}). Relayers read it from there.` };
  });
  const toSelf = (signed: Parameters<typeof selfRelay>[2]['signed']) => a.run(async (step) => {
    const pub = publicClientFor(p.chain);
    if (!pub || !p.account || !p.chain.vault || !p.link.address) throw new Error('Connect a wallet first.');
    step('Confirm the transaction in your wallet');
    const wallet = await getWallet();
    const hash = await selfRelay(pub, wallet, { vault: p.chain.vault, owner: p.link.address, keyBlob: p.account.keyBlob, keyRegistered: p.view.keyRegistered, signed });
    p.view.refresh();
    return { message: 'Executed from your wallet.', hash };
  });
  return { a, ctxFor, toFeed, toLedger, toSelf };
}

function SendButtons({ disabled, busy, onLedger: runLedger, onFeed: runFeed, onSelf: runSelf, link, stark, ask, title, lines }: { ask: (r: SignRequest) => void; title: string; lines: ReadonlyArray<readonly [string, string]>; disabled: boolean; busy: boolean; onLedger: () => void; onFeed: () => void; onSelf: () => void; link: WalletLink; stark: StarknetLink }) {
  const needsStarkWallet = stark.configured && !stark.address;
  const onLedger = () => ask({ title, lines, via: 'ledger', run: runLedger });
  const onFeed = () => ask({ title, lines, via: 'feed', run: runFeed });
  const onSelf = () => ask({ title, lines, via: 'self', run: runSelf });
  return (
    <div className="ex-actions">
      {stark.configured ? (
        <button className="ex-btn ex-primary" type="button" disabled={(disabled && !needsStarkWallet) || busy} onClick={needsStarkWallet ? () => { const w = stark.wallets[0]; if (w) void stark.connect(w).catch(() => undefined); } : onLedger}>
          {busy ? <><Spin />Working…</> : needsStarkWallet ? (stark.wallets.length ? 'Connect Starknet wallet' : 'No Starknet wallet found') : 'Sign and post to ledger'}
        </button>
      ) : null}
      <button className={`ex-btn${stark.configured ? '' : ' ex-primary'}`} type="button" disabled={disabled || busy} onClick={onFeed}>{busy ? <><Spin />Working…</> : 'Sign and send to relayer feed'}</button>
      <button className="ex-btn" type="button" disabled={busy || (!!link.address && disabled)} onClick={link.address ? onSelf : link.connect}>{link.address ? 'Sign and execute myself' : 'Connect wallet to execute myself'}</button>
    </div>
  );
}

/* ---------- Withdraw ---------- */
export function WithdrawPanel(p: PanelProps) {
  const { chain, account, view, link } = p;
  const [token, setToken] = useState<string>(NATIVE_TOKEN);
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState('');
  const [feeBps, setFeeBps] = useState<bigint>(10n);
  const { a, ctxFor, toFeed, toLedger, toSelf } = useSubmitter(p);
  const meta = metaOf(view, token) ?? view.tokens[0]!;
  const parsed = parseAmount(amount, meta.decimals);
  const dest = to || link.address || '';
  const destOk = isAddress(dest);
  const fee = parsed === null ? 0n : relayerFeeFor(parsed, feeBps);
  const covered = parsed !== null && parsed + fee <= vaultBal(view, token);
  const ready = parsed !== null && covered && destOk;
  const sign = () => signWithdraw(ctxFor(feeBps), { token: meta.address, amount: parsed!, to: getAddress(dest) });
  return (
    <Gate chain={chain} account={account}>
      <div className="ex-stack">
        <p className="ex-note">Withdraw to any address. The destination is part of what your key signs, so a relayer cannot change it.</p>
        <TokenSelect view={view} value={token} onChange={setToken} label="Token" />
        <label className="ex-field">
          <span>Amount <button type="button" className="ex-link" onClick={() => {
            const bal = vaultBal(view, token);
            const net = (bal * 10_000n) / (10_000n + feeBps);
            setAmount(formatAmount(net, meta.decimals, 18).replace(/,/g, ''));
          }}>Max {formatAmount(vaultBal(view, token), meta.decimals)}</button></span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" />
        </label>
        <label className="ex-field">
          <span>Send to</span>
          <input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder={link.address ?? '0x…'} spellCheck={false} />
        </label>
        <FeePicker value={feeBps} onChange={setFeeBps} />
        <dl className="ex-sum">
          <div><dt>You receive</dt><dd>{parsed === null ? '–' : `${formatAmount(parsed, meta.decimals)} ${meta.symbol}`}</dd></div>
          <div><dt>Relayer fee</dt><dd>{parsed === null ? '–' : `${formatAmount(fee, meta.decimals)} ${meta.symbol}`}</dd></div>
          <div><dt>Taken from vault</dt><dd>{parsed === null ? '–' : `${formatAmount(parsed + fee, meta.decimals)} ${meta.symbol}`}</dd></div>
        </dl>
        {parsed !== null && !covered && <p className="ex-msg ex-bad">Your vault balance does not cover the amount plus the fee.</p>}
        {dest && !destOk && <p className="ex-msg ex-bad">That is not a valid address.</p>}
        <SendButtons ask={p.ask} title="Sign withdrawal" lines={[['Chain', chain.name], ['Withdraw', `${formatAmount(parsed ?? 0n, meta.decimals)} ${meta.symbol}`], ['To', dest], ['Relayer fee', `${formatAmount(fee, meta.decimals)} ${meta.symbol} (${Number(feeBps) / 100}%)`], ['Valid for', '1 hour']]} disabled={!ready} busy={a.busy} link={link} stark={p.stark} onLedger={() => void toLedger(sign(), feeBps)} onFeed={() => void toFeed(sign(), feeBps)} onSelf={() => void toSelf(sign())} />
        <Result chain={chain} a={a} />
      </div>
    </Gate>
  );
}

/* ---------- Swap ---------- */
const QUOTE_TTL_MS = 25_000;

export function SwapPanel(p: PanelProps) {
  const { chain, account, view, link } = p;
  const [tokenIn, setTokenIn] = useState<string>(NATIVE_TOKEN);
  const [tokenOut, setTokenOut] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [slippage, setSlippage] = useState(50);
  const [feeBps, setFeeBps] = useState<bigint>(10n);
  const [quote, setQuote] = useState<{ q: SwapQuote; at: number; key: string } | null>(null);
  const q = useAction();
  const { a, ctxFor, toFeed, toLedger, toSelf } = useSubmitter(p);
  const out = tokenOut || view.tokens.find((t) => t.address !== tokenIn)?.address || '';
  const mIn = metaOf(view, tokenIn) ?? view.tokens[0]!;
  const mOut = metaOf(view, out);
  const parsed = parseAmount(amount, mIn.decimals);
  const key = `${tokenIn}|${out}|${parsed}|${slippage}`;
  const fresh = quote && quote.key === key && Date.now() - quote.at < QUOTE_TTL_MS ? quote.q : null;
  const fee = parsed === null ? 0n : relayerFeeFor(parsed, feeBps);
  const covered = parsed !== null && parsed + fee <= vaultBal(view, tokenIn);
  const sameToken = tokenIn.toLowerCase() === out.toLowerCase();
  const canQuote = parsed !== null && covered && !sameToken && !!mOut && !!view.executor;

  const getQuote = () => q.run(async () => {
    if (parsed === null || !view.executor) throw new Error('Not ready.');
    const result = await requestSwapQuote({ chainId: chain.chainId, tokenIn: mIn.address, tokenOut: out as Address, amountIn: parsed, executor: view.executor, slippageBps: slippage });
    setQuote({ q: result, at: Date.now(), key });
    return { message: 'Quote ready. It is valid for a few seconds.' };
  });
  const sign = () => {
    if (!fresh || parsed === null) throw new Error('Get a fresh quote first.');
    return signSwap(ctxFor(feeBps), { tokenIn: mIn.address, tokenOut: out as Address, amountIn: parsed, minOut: fresh.minOut, route: { target: fresh.target, data: fresh.data } });
  };
  const guard = (fn: () => void) => { try { fn(); } catch (e) { a.run(async () => { throw e; }); } };

  return (
    <Gate chain={chain} account={account}>
      <div className="ex-stack">
        <p className="ex-note">Swap inside the vault. The route is part of what you sign and the vault enforces your minimum output. The result stays in your vault balance.</p>
        <div className="ex-pair">
          <TokenSelect view={view} value={tokenIn} onChange={(v) => { setTokenIn(v); setQuote(null); }} label="Sell" />
          <TokenSelect view={view} value={out} onChange={(v) => { setTokenOut(v); setQuote(null); }} label="Buy" />
        </div>
        {view.tokens.length < 2 && <p className="ex-msg">Add a token in Balances to have something to swap into.</p>}
        <label className="ex-field">
          <span>Amount <button type="button" className="ex-link" onClick={() => {
            const net = (vaultBal(view, tokenIn) * 10_000n) / (10_000n + feeBps);
            setAmount(formatAmount(net, mIn.decimals, 18).replace(/,/g, ''));
          }}>Max {formatAmount(vaultBal(view, tokenIn), mIn.decimals)}</button></span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.0" />
        </label>
        <div className="ex-pair">
          <div className="ex-field">
            <span>Slippage</span>
            <div className="ex-seg" role="radiogroup" aria-label="Slippage">
              {[30, 50, 100].map((s) => <button key={s} type="button" role="radio" aria-checked={slippage === s} className={slippage === s ? 'on' : ''} onClick={() => setSlippage(s)}>{s / 100}%</button>)}
            </div>
          </div>
          <FeePicker value={feeBps} onChange={setFeeBps} />
        </div>
        <dl className="ex-sum">
          <div><dt>Expected</dt><dd>{fresh && mOut ? `${formatAmount(fresh.amountOut, mOut.decimals)} ${mOut.symbol}` : '–'}</dd></div>
          <div><dt>Minimum you get</dt><dd>{fresh && mOut ? `${formatAmount(fresh.minOut, mOut.decimals)} ${mOut.symbol}` : '–'}</dd></div>
          <div><dt>Relayer fee</dt><dd>{parsed === null ? '–' : `${formatAmount(fee, mIn.decimals)} ${mIn.symbol}`}</dd></div>
        </dl>
        {parsed !== null && !covered && <p className="ex-msg ex-bad">Your vault balance does not cover the amount plus the fee.</p>}
        <button className="ex-btn" type="button" disabled={!canQuote || q.busy} onClick={() => void getQuote()}>{q.busy ? 'Getting quote…' : fresh ? 'Refresh quote' : 'Get quote'}</button>
        <Result chain={chain} a={q} />
        <SendButtons ask={p.ask} title="Sign swap" lines={[['Chain', chain.name], ['Sell', `${formatAmount(parsed ?? 0n, mIn.decimals)} ${mIn.symbol}`], ['Receive at least', fresh && mOut ? `${formatAmount(fresh.minOut, mOut.decimals)} ${mOut.symbol}` : '–'], ['Relayer fee', `${formatAmount(fee, mIn.decimals)} ${mIn.symbol} (${Number(feeBps) / 100}%)`], ['Valid for', '1 hour']]} disabled={!fresh} busy={a.busy} link={link} stark={p.stark} onLedger={() => guard(() => void toLedger(sign(), feeBps))} onFeed={() => guard(() => void toFeed(sign(), feeBps))} onSelf={() => guard(() => void toSelf(sign()))} />
        <Result chain={chain} a={a} />
      </div>
    </Gate>
  );
}

/* ---------- Orders ---------- */
type OrderState = 'open' | 'closed' | 'expired';

export function OrdersPanel({ chain, account, view, link, stark }: PanelProps) {
  const [orders, setOrders] = useState<FeedOrder[] | null>(null);
  const [states, setStates] = useState<Record<string, OrderState>>({});
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const a = useAction();
  const getWallet = useWalletClient(link, chain);

  useEffect(() => {
    if (!account || !chain.vault) return;
    let cancelled = false;
    (async () => {
      try {
        const remote = await listOrders(chain.chainId, chain.vault!, account.accountId).catch(() => [] as FeedOrder[]);
        const mine = loadLocalOrders(account.accountId, chain.chainId);
        const seen = new Set(remote.map((o) => o.order.nonce));
        const list = [...remote, ...mine.filter((o) => !seen.has(o.order.nonce))];
        const pub = publicClientFor(chain);
        const next: Record<string, OrderState> = {};
        await Promise.all(list.map(async (o) => {
          const used = pub ? await isNonceUsed(pub, chain.vault!, account.accountId, BigInt(o.order.nonce!)).catch(() => false) : false;
          next[o.id] = used ? 'closed' : o.deadline * 1000 < Date.now() ? 'expired' : 'open';
        }));
        if (cancelled) return;
        setOrders(list.sort((x, y) => y.createdAt - x.createdAt)); setStates(next); setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load orders.');
      }
    })();
    return () => { cancelled = true; };
  }, [account, chain, tick]);

  useEffect(() => { const id = window.setInterval(() => setTick((t) => t + 1), 10_000); return () => window.clearInterval(id); }, []);

  const label = useMemo(() => (o: FeedOrder) => {
    const t = (addr?: string) => (addr ? metaOf(view, addr) : undefined);
    if (o.kind === 'withdraw') {
      const m = t(o.order.token);
      return `Withdraw ${m ? formatAmount(BigInt(o.order.amount!), m.decimals) : o.order.amount} ${m?.symbol ?? shortHex(o.order.token ?? '')}`;
    }
    const i = t(o.order.tokenIn); const m = t(o.order.tokenOut);
    return `Swap ${i ? formatAmount(BigInt(o.order.amountIn!), i.decimals) : o.order.amountIn} ${i?.symbol ?? shortHex(o.order.tokenIn ?? '')} → ${m?.symbol ?? shortHex(o.order.tokenOut ?? '')}`;
  }, [view]);

  const cancel = (o: FeedOrder) => a.run(async () => {
    const pub = publicClientFor(chain);
    if (!pub || !account || !chain.vault || !link.address) throw new Error('Connect a wallet first.');
    const nonce = BigInt(o.order.nonce!);
    const { signature } = signCancel({ account, chainId: chain.chainId, vault: chain.vault }, nonce);
    const wallet = await getWallet();
    const hash = await cancelOnChain(pub, wallet, { vault: chain.vault, owner: link.address, account: account.accountId, nonce, signature, keyBlob: account.keyBlob, keyRegistered: view.keyRegistered });
    setTick((t) => t + 1);
    return { message: 'Order cancelled on chain.', hash };
  });

  const cancelLedger = (o: FeedOrder) => a.run(async (step) => {
    if (!account || !chain.vault) throw new Error('Unlock your account first.');
    const nonce = BigInt(o.order.nonce!);
    const { signature } = signCancel({ account, chainId: chain.chainId, vault: chain.vault }, nonce);
    step('Confirm in your Starknet wallet');
    const hash = await stark.post('cancel_order', cancelOrderCalldata({ account: account.accountId, chainId: chain.chainId, nonce, signature }));
    return { message: `Cancel posted to the ledger (${shortHex(hash)}). Relayers stop picking it up.` };
  });

  return (
    <Gate chain={chain} account={account}>
      <div className="ex-stack">
        {error && <p className="ex-msg ex-bad">{error}</p>}
        {orders && orders.length === 0 && <p className="ex-empty">No orders yet. Orders you sign for relayers show up here.</p>}
        <ul className="ex-orders">
          {(orders ?? []).map((o) => (
            <li key={o.id}>
              <div><strong>{label(o)}</strong><small>Fee {o.relayerFee} · {shortHex(o.id)}</small></div>
              <span className={`ex-pill ex-${states[o.id] ?? 'open'}`}>{states[o.id] ?? 'open'}</span>
              {states[o.id] === 'open' && stark.configured && stark.address && <button className="ex-link" type="button" onClick={() => void cancelLedger(o)}>Cancel on ledger</button>}
              {states[o.id] === 'open' && <button className="ex-link" type="button" onClick={() => (link.address ? void cancel(o) : link.connect())}>Cancel on chain</button>}
              {o.reportedTx && <a className="ex-link" href={explorerTxUrl(chain, o.reportedTx) ?? undefined} target="_blank" rel="noreferrer">Tx</a>}
            </li>
          ))}
        </ul>
        <p className="ex-note">Cancelling needs a transaction from your wallet. Orders also expire by themselves at their deadline.</p>
        <Result chain={chain} a={a} />
      </div>
    </Gate>
  );
}
