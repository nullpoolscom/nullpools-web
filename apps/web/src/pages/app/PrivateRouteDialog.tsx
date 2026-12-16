import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formatUnits, isAddress, type Address } from 'viem';
import { activeEvmChains, explorerTxUrl, type EvmChainInfo } from '../../lib/evmChains';
import { routeApi } from '../../lib/route/api';
import { advance, confirmSent, createRoute, drive, markSent, quoteRoute, type DriveDeps, type Quote } from '../../lib/route/engine';
import { NATIVE_ROUTE_ASSET, routeAssetFor, supported, type ExchangeCurrency } from '../../lib/route/plan';
import { getRoute, listRoutes, nextWalletIndex, saveRoute, snapshot, subscribe, withLog } from '../../lib/route/store';
import { assetKey, type RouteRecord } from '../../lib/route/types';
import { oneTimeWallet, scanWallets, sweepIntoVault } from '../../lib/route/wallet';
import { NATIVE_TOKEN } from '../../lib/vault/abi';
import { formatAmount, parseAmount, shortHex } from '../../lib/vault/format';
import { relayerFeeFor, signWithdraw } from '../../lib/vault/trade';
import { DELIVERY_LABEL, sendSigned, useAction, type Delivery } from './actions';
import type { AppCtx } from './ctx';
import { publicClientFor, useWalletClient } from './data';
import { Options } from './Dialogs';
import { ChainPicker, Modal, NotDeployed, Progress, SuccessMark, codeClass, fieldLabel, inputClass, primaryBtn, secondaryBtn, warnBox } from './kit';

const STARKNET_ADDRESS = /^0x[0-9a-fA-F]{60,64}$/;
const routeChains = activeEvmChains.filter((c) => NATIVE_ROUTE_ASSET[c.chainId]);
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour12: false });

function useRoutes() { useSyncExternalStore(subscribe, snapshot); }

/** The steps shown above the log, with one marked as running. */
function timeline(rec: RouteRecord): { label: string; state: 'done' | 'now' | 'todo' | 'failed' }[] {
  const hops = rec.legs.length;
  const labels = rec.kind === 'deposit'
    ? ['Route created', 'Send funds to the exchange', hops > 1 ? `Exchange swaps (${hops} steps)` : 'Exchange swaps', 'Funds reach your one-time wallet', 'Deposit into the vault']
    : ['Route created', 'Withdrawal signed and sent', 'A relayer runs it', hops > 1 ? `Exchange swaps (${hops} steps)` : 'Exchange swaps', 'Delivered to your address'];
  const last = rec.legs[rec.legs.length - 1]!;
  let at: number;
  const f = rec.legs[0]!;
  if (rec.stage === 'done') at = labels.length;
  else if (rec.stage === 'failed') {
    // Show how far it really got, not how far it was supposed to get.
    const moved = f.status !== 'waiting' || !!f.payinHash;
    at = rec.kind === 'withdraw' ? (rec.log.some((l) => l.text.startsWith('Signed')) ? (moved ? 3 : 2) : 1) : moved ? (last.status === 'finished' ? 3 : 2) : 1;
  }
  else if (rec.kind === 'deposit') at = rec.stage === 'created' || rec.stage === 'awaiting_funds' ? 1 : rec.stage === 'vault_deposit' ? 4 : last.status === 'finished' ? 3 : 2;
  else at = rec.stage === 'created' ? 1 : rec.stage === 'sending' ? 2 : 3;
  return labels.map((label, i) => ({ label, state: i < at ? 'done' : i === at ? (rec.stage === 'failed' ? 'failed' : 'now') : 'todo' }));
}

function Timeline({ rec }: { rec: RouteRecord }) {
  return (
    <ol className="space-y-2">
      {timeline(rec).map((s) => (
        <li key={s.label} className={`flex items-center gap-3 text-[12px] ${s.state === 'todo' ? 'text-[#746d89]' : s.state === 'failed' ? 'text-[#ff9b86]' : 'text-[#e9e4f5]'}`}>
          <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border text-[10px] ${s.state === 'done' ? 'border-[#a3f0a3]/50 bg-[#a3f0a3]/15 text-[#a3f0a3]' : s.state === 'now' ? 'border-[#a78bfa] bg-[#a78bfa]/20 np-pulse' : s.state === 'failed' ? 'border-[#ff9b86]/60 text-[#ff9b86]' : 'border-white/[.12]'}`}>{s.state === 'done' ? '✓' : s.state === 'failed' ? '!' : ''}</span>
          <span>{s.label}</span><span className="sr-only">{s.state}</span>
        </li>
      ))}
    </ol>
  );
}

function LogPanel({ rec }: { rec: RouteRecord }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [rec.log.length]);
  const tone = { info: 'text-[#b5aecb]', ok: 'text-[#a3f0a3]', warn: 'text-[#ffb49b]', error: 'text-[#ff9b86]' } as const;
  return (
    <div>
      <span className={fieldLabel}>Log</span>
      <div ref={box} role="log" aria-live="polite" className="max-h-44 overflow-y-auto rounded-xl border border-white/[.08] bg-[#100d20]/70 p-3">
        {rec.log.map((l, i) => <p key={i} className={`${codeClass} break-words leading-5 ${tone[l.level]}`}><span className="text-[#746d89]">{clock(l.at)}</span>  {l.text}</p>)}
      </div>
    </div>
  );
}

/** Dependencies of the route engine, wired to this chain's public RPC and this account's derived wallets. */
function useDriveDeps(ctx: AppCtx): DriveDeps | null {
  const { chain, account } = ctx;
  return useMemo(() => {
    const pub = publicClientFor(chain);
    if (!pub || !account) return null;
    return {
      api: routeApi,
      now: () => Date.now(),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      balanceOf: (a) => pub.getBalance({ address: a }),
      sweep: (rec) => sweepIntoVault(pub, chain, account.derive, rec.walletIndex ?? 0, account.accountId),
      waitTx: async (hash) => ((await pub.waitForTransactionReceipt({ hash })).status === 'success' ? 'success' : 'reverted'),
      fmt: (wei) => `${formatAmount(wei, 18, 8)} ${chain.nativeSymbol}`,
    } satisfies DriveDeps;
  }, [chain, account]);
}

function RouteRun({ ctx, id, onClose }: { ctx: AppCtx; id: string; onClose: () => void }) {
  useRoutes();
  const { chain, account, link } = ctx;
  const rec = account ? getRoute(account.accountId, id) : undefined;
  const deps = useDriveDeps(ctx);
  const active = !!rec && rec.stage !== 'done' && rec.stage !== 'failed';
  const first = rec?.legs[0];
  const srcChain = first ? activeEvmChains.find((c) => NATIVE_ROUTE_ASSET[c.chainId] && assetKey(NATIVE_ROUTE_ASSET[c.chainId]!) === assetKey(first.from)) : undefined;
  const getWallet = useWalletClient(link, srcChain ?? chain);
  const send = useAction();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!active || !deps || !account) return;
    let stop = false;
    void drive(id, account.accountId, deps, () => stop).then(() => ctx.view.refresh());
    return () => { stop = true; };
  }, [active, deps, account, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rec || !account) return <p className="text-sm text-[#ff9b86]">This route was not found on this device.</p>;
  const ticker = first!.from.ticker.toUpperCase();
  const waiting = rec.kind === 'deposit' && (rec.stage === 'awaiting_funds' || rec.stage === 'created');

  const sendFromWallet = () => send.run(async (step) => {
    if (!srcChain || !link.address) throw new Error('Connect a wallet on the source chain first.');
    const value = parseAmount(first!.amountIn, 18);
    if (value === null) throw new Error('Bad amount.');
    step('Confirm the transfer in your wallet');
    const wallet = await getWallet();
    const hash = await wallet.sendTransaction({ to: first!.depositAddress as Address, value, account: link.address, chain: wallet.chain ?? null });
    await confirmSent(routeApi, rec, hash);
    return { message: 'Sent. The exchange is picking it up.', hash };
  });

  return (
    <div className="space-y-5">
      <Timeline rec={rec} />
      {waiting && (
        <div className="space-y-2 rounded-xl border border-[#a78bfa]/30 bg-[#a78bfa]/[.08] p-3 text-[11px] text-[#cfc8e4]">
          <p>Send exactly <b className="text-white">{first!.amountIn} {ticker}</b> on <b className="text-white">{first!.from.network}</b> to this address. Send nothing else and use no other network.</p>
          <p className={`${codeClass} break-all text-[#e9e4f5]`}>{first!.depositAddress}</p>
          <div className="flex flex-wrap gap-2">
            <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={() => { void navigator.clipboard?.writeText(first!.depositAddress); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy address'}</button>
            {srcChain && !send.busy && <button className={primaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={link.address ? () => void sendFromWallet() : link.connect}>{link.address ? `Send from my wallet` : 'Connect wallet'}</button>}
          </div>
          <p className="text-[10px] text-[#9d96b2]">The funds go to the exchange, not to Nullpools. If the route fails, the exchange refunds to the refund address you entered.</p>
        </div>
      )}
      {send.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{send.error}</p>}
      {(active || send.busy) && <Progress step={send.busy ? send.step : rec.stage === 'awaiting_funds' ? 'Waiting for your transfer' : rec.stage === 'sending' ? 'Waiting for a relayer' : rec.stage === 'vault_deposit' ? 'Depositing into the vault' : 'The exchange is working'} />}
      {rec.stage === 'done' && (
        <div className="flex items-center gap-3 text-[#a3f0a3]"><SuccessMark /><p className="text-sm text-[#e9e4f5]">{rec.kind === 'deposit' ? 'Deposited into your shadow account.' : 'Delivered to your address.'}</p>
          {rec.vaultTx && explorerTxUrl(chain, rec.vaultTx) && <a className={`${codeClass} text-[#cfc8e4] underline underline-offset-4`} href={explorerTxUrl(chain, rec.vaultTx) ?? undefined} target="_blank" rel="noreferrer">View {shortHex(rec.vaultTx)}</a>}</div>
      )}
      {rec.stage === 'failed' && <p role="alert" className={warnBox}>{rec.error ?? 'The route stopped.'}</p>}
      <LogPanel rec={rec} />
      <div className="flex flex-wrap gap-3">
        <button className={secondaryBtn} onClick={onClose}>{active ? 'Close (it keeps running if you reopen this)' : 'Close'}</button>
      </div>
    </div>
  );
}

function useQuote(from: ReturnType<typeof routeAssetFor>, to: ReturnType<typeof routeAssetFor>, amount: string, extraHop: boolean) {
  const [state, setState] = useState<{ q: Quote | null; error: string | null; loading: boolean }>({ q: null, error: null, loading: false });
  useEffect(() => {
    const n = Number(amount);
    if (!from || !to || !(n > 0) || !/^\d*\.?\d+$/.test(amount.trim())) { setState({ q: null, error: null, loading: false }); return; }
    let off = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    const t = setTimeout(() => {
      quoteRoute(routeApi, from, to, amount.trim(), extraHop)
        .then((q) => { if (!off) setState({ q, error: null, loading: false }); })
        .catch((e: Error) => { if (!off) setState({ q: null, error: e.message.split('\n')[0] ?? 'No quote available.', loading: false }); });
    }, 500);
    return () => { off = true; clearTimeout(t); };
  }, [from, to, amount, extraHop]);
  return state;
}

function QuoteLine({ s, toTicker }: { s: ReturnType<typeof useQuote>; toTicker: string }) {
  if (s.loading) return <p className="text-[11px] text-[#8b8499]">Getting a quote…</p>;
  if (s.error) return <p className="text-[11px] text-[#ff9b86]">{s.error}</p>;
  if (!s.q) return null;
  const small = s.q.belowMin !== null ? s.q.legs[s.q.belowMin]! : null;
  return (
    <p className="text-[11px] text-[#b5aecb]">
      You should receive about <b className="text-white">{Number(s.q.out).toPrecision(5)} {toTicker}</b> after {s.q.legs.length} exchange step{s.q.legs.length > 1 ? 's' : ''}. The rate can move a little.
      {small && <span className="text-[#ff9b86]"> Too small: the minimum for step {s.q.belowMin! + 1} is {small.min} {small.hop.from.ticker.toUpperCase()}.</span>}
    </p>
  );
}

const Disclosure = () => (
  <p className={warnBox}>Funds pass through a third-party exchange service and one-time wallets, and the exchange fee is already in the quote. It takes a few minutes. This breaks the on-chain link between your wallet and your account. It does not hide that a deposit or withdrawal happened, and the exchange sees the amounts. The contracts are unaudited.</p>
);

function useCurrencies() {
  const [list, setList] = useState<ExchangeCurrency[] | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let off = false;
    Promise.all([routeApi.configured(), routeApi.currencies()]).then(([c, l]) => { if (!off) { setOk(c); setList(l); } }).catch(() => { if (!off) { setOk(false); } });
    return () => { off = true; };
  }, []);
  return { list, ok };
}

function Resume({ ctx, kind, open }: { ctx: AppCtx; kind: RouteRecord['kind']; open: (id: string) => void }) {
  useRoutes();
  if (!ctx.account) return null;
  const rows = listRoutes(ctx.account.accountId).filter((r) => r.kind === kind && r.chainId === ctx.chain.chainId).slice(0, 4);
  if (rows.length === 0) return null;
  return (
    <div>
      <span className={fieldLabel}>Your routes on this chain</span>
      <ul className="space-y-2">{rows.map((r) => (
        <li key={r.id}><button className={secondaryBtn + ' w-full !justify-between !py-2.5 text-[12px]'} onClick={() => open(r.id)}><span>{r.amount} {r.legs[0]!.from.ticker.toUpperCase()} · {clock(r.createdAt)}</span><span className={r.stage === 'done' ? 'text-[#a3f0a3]' : r.stage === 'failed' ? 'text-[#ff9b86]' : 'text-[#cdbdff]'}>{r.stage === 'done' ? 'Done' : r.stage === 'failed' ? 'Stopped' : 'Resume'}</span></button></li>
      ))}</ul>
    </div>
  );
}

function Recover({ ctx }: { ctx: AppCtx }) {
  const { chain, account } = ctx;
  const a = useAction();
  const [found, setFound] = useState<{ index: number; address: Address; balance: bigint }[] | null>(null);
  if (!account) return null;
  const pub = publicClientFor(chain);
  const scan = () => a.run(async (step) => {
    if (!pub) throw new Error('No RPC for this chain.');
    step('Looking through your one-time wallets');
    const list = await scanWallets(pub, account.derive);
    setFound(list);
    return { message: list.length ? `Found funds in ${list.length} wallet${list.length > 1 ? 's' : ''}.` : 'No leftover funds found.' };
  });
  const sweep = (index: number) => a.run(async (step) => {
    if (!pub) throw new Error('No RPC for this chain.');
    step('Depositing into the vault');
    const { hash } = await sweepIntoVault(pub, chain, account.derive, index, account.accountId);
    await pub.waitForTransactionReceipt({ hash });
    setFound((f) => f?.filter((w) => w.index !== index) ?? null);
    ctx.view.refresh();
    return { message: 'Recovered into your vault balance.', hash };
  });
  return (
    <details className="rounded-xl border border-white/[.08] bg-white/[.02] p-3 text-[11px] text-[#9d96b2]">
      <summary className="cursor-pointer font-semibold text-[#cfc8e4]">Recover funds</summary>
      <p className="mt-2">If a route was interrupted after the exchange paid out, the funds wait in a one-time wallet only your account can open. Look for them and put them into the vault.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {a.busy ? <Progress step={a.step} /> : <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={() => void scan()}>Look for funds</button>}
      </div>
      {a.error && <p className="mt-2 text-[#ff9b86]">{a.error}</p>}
      {a.done && !a.busy && <p className="mt-2 text-[#a3f0a3]">{a.done.message}</p>}
      {found?.map((w) => <div key={w.index} className="mt-2 flex items-center justify-between gap-3"><span className={codeClass}>{shortHex(w.address)} · {formatAmount(w.balance, 18, 8)} {chain.nativeSymbol}</span><button disabled={a.busy} className={primaryBtn + ' !px-3 !py-1.5 text-[11px]'} onClick={() => void sweep(w.index)}>Deposit</button></div>)}
    </details>
  );
}

export default function PrivateRouteDialog({ ctx, kind, onClose }: { ctx: AppCtx; kind: 'deposit' | 'withdraw'; onClose: () => void }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const [routeId, setRouteId] = useState<string | null>(null);
  const { list, ok } = useCurrencies();
  const vaultAsset = routeAssetFor(chain.chainId);
  const chains = useMemo(() => (list ? routeChains.filter((c) => supported(list, NATIVE_ROUTE_ASSET[c.chainId]!)) : routeChains), [list]);
  const [other, setOther] = useState<EvmChainInfo>(() => routeChains.find((c) => c.chainId === chain.chainId) ?? routeChains[0]!);
  const [amount, setAmount] = useState('');
  const [addr, setAddr] = useState('');
  const [mid, setMid] = useState('');
  const [showRefund, setShowRefund] = useState(false);
  const [extraHop, setExtraHop] = useState(true);
  const [fee, setFee] = useState<bigint>(10n);
  const [via, setVia] = useState<Delivery>('feed');
  const a = useAction();
  const getWallet = useWalletClient(link, chain);

  const otherAsset = routeAssetFor(other.chainId);
  const from = kind === 'deposit' ? otherAsset : vaultAsset;
  const to = kind === 'deposit' ? vaultAsset : otherAsset;
  const same = !!from && !!to && assetKey(from) === assetKey(to);
  const twoHops = same || extraHop;
  const refund = (addr.trim() || link.address) ?? '';
  const refundOk = isAddress(refund, { strict: false });
  const midVal = mid.trim() || stark.address || '';
  const midOk = !twoHops || STARKNET_ADDRESS.test(midVal);
  const q = useQuote(from, to, amount, extraHop);
  const parsed = parseAmount(amount, 18);
  const have = view.vault[NATIVE_TOKEN] ?? 0n;
  const tooMuch = kind === 'withdraw' && parsed !== null && parsed > have;
  const deployed = !!chain.vault && ctx.activation.of(chain) !== 'inactive';
  const quoteOk = !!q.q && q.q.belowMin === null;
  const ready = deployed && !!vaultAsset && parsed !== null && parsed > 0n && !tooMuch && quoteOk && refundOk && midOk && (kind === 'deposit' || link.address !== undefined || !!addr.trim());
  const title = kind === 'deposit' ? 'Private deposit' : 'Private withdraw';

  const create = () => a.run(async (step) => {
    if (!account || !chain.vault || !from || !to || parsed === null) throw new Error('Check the form first.');
    step('Setting up your route');
    const common = { chainId: chain.chainId, account: account.accountId, from, to, extraHop, refundMiddle: midVal || undefined };
    if (kind === 'deposit') {
      const index = nextWalletIndex(account.accountId);
      const w = oneTimeWallet(account.derive, index);
      const rec = await createRoute(routeApi, { ...common, kind, amount: amount.trim(), finalTo: w.address, refundFirst: refund, walletIndex: index, walletAddress: w.address });
      setRouteId(rec.id);
      return { message: 'Route ready.' };
    }
    const gross = parsed; const net = gross - relayerFeeFor(gross, fee);
    const rec = await createRoute(routeApi, { ...common, kind, amount: formatUnits(net, 18), finalTo: refund, refundFirst: refund });
    setRouteId(rec.id);
    try {
      step('Signing with your ML-DSA key');
      const signed = signWithdraw({ account, chainId: chain.chainId, vault: chain.vault, feeBps: fee }, { token: NATIVE_TOKEN, amount: gross, to: rec.legs[0]!.depositAddress as Address });
      await sendSigned({ chain, account, view, link, stark, getWallet, step }, via, signed, fee);
      markSent(rec, null, `Signed withdrawal delivered through ${DELIVERY_LABEL[via]}.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message.split('\n')[0] ?? 'Could not send the withdrawal.' : 'Could not send the withdrawal.';
      saveRoute(withLog({ ...rec, stage: 'failed', error: `${msg} Nothing left your vault.` }, `${msg} Nothing left your vault.`, 'error'));
    }
    return { message: 'Route started.' };
  });

  return (
    <Modal title={title} subtitle={kind === 'deposit' ? 'Fund your account without a link from your wallet to it, through the exchange and a one-time wallet.' : 'Withdraw through the exchange so the payout is not tied to the vault.'} onClose={onClose} wide>
      {!account ? <p className="text-sm text-[#9d96b2]">Unlock your account first.</p> : routeId ? <RouteRun ctx={ctx} id={routeId} onClose={onClose} /> : ok === false ? (
        <p className={warnBox}>The private route is not available right now. Use the regular {kind} instead.</p>
      ) : (
        <div className="space-y-5">
          <ChainPicker label={kind === 'deposit' ? 'Credit to vault on' : 'Withdraw from vault on'} value={chain} onChange={setChain} chains={chains} />
          {(!chain.vault || ctx.activation.of(chain) === 'inactive') && <NotDeployed ctx={ctx} onClose={onClose} />}
          {!vaultAsset && <p className={warnBox}>Private route is not available on {chain.name}. Pick another chain.</p>}
          <ChainPicker label={kind === 'deposit' ? 'Pay with' : 'Receive on'} value={other} onChange={setOther} chains={chains} />
          <div>
            <span className={fieldLabel}>Amount ({(kind === 'deposit' ? other : chain).nativeSymbol})</span>
            <input inputMode="decimal" className={inputClass} placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
            {kind === 'withdraw' && <p className="mt-2 text-[10px] text-[#8b8499]">In vault: {formatAmount(have, 18)} {chain.nativeSymbol}{have > 0n && <button className="ml-2 underline" onClick={() => setAmount(formatAmount(have, 18, 18))}>Max</button>}</p>}
            {tooMuch && <p className="mt-1 text-[12px] text-[#ff9b86]">More than your vault balance.</p>}
          </div>
          <QuoteLine s={q} toTicker={to?.ticker.toUpperCase() ?? ''} />
          {kind === 'withdraw' && (
            <label className="block"><span className={fieldLabel}>Send to</span>
              <input className={inputClass} placeholder={link.address ?? '0x… address'} value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} />
              {!refundOk && addr.trim() !== '' && <span className="mt-1 block text-[11px] text-[#ff9b86]">Not a valid address.</span>}
            </label>
          )}
          {!same && (
            <label className="flex items-center gap-3 text-[12px] text-[#cfc8e4]"><input type="checkbox" checked={extraHop} onChange={(e) => setExtraHop(e.target.checked)} />Add an extra hop through Starknet (slower, harder to follow)</label>
          )}
          {kind === 'deposit' && (
            <p className="text-[11px] leading-5 text-[#8b8499]">If the route fails, the exchange refunds to {refundOk ? shortHex(refund) : 'the wallet you connect'}{' '}
              <button type="button" className="underline underline-offset-2" onClick={() => setShowRefund((v) => !v)}>{showRefund ? 'Hide' : 'Change'}</button>
            </p>
          )}
          {kind === 'deposit' && showRefund && (
            <label className="block"><span className={fieldLabel}>Refund address on {other.name}</span>
              <input className={inputClass} placeholder={link.address ?? '0x… address'} value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} />
              {!refundOk && addr.trim() !== '' && <span className="mt-1 block text-[11px] text-[#ff9b86]">Not a valid address.</span>}
            </label>
          )}
          {twoHops && (showRefund || !midOk) && (
            <label className="block"><span className={fieldLabel}>Starknet refund address</span>
              <input className={inputClass} placeholder={stark.address ?? '0x… Starknet address'} value={mid} onChange={(e) => setMid(e.target.value)} spellCheck={false} />
              {!midOk && <span className="mt-1 block text-[11px] text-[#8b8499]">This route passes through Starknet, so the exchange needs an address there to refund to if it fails mid-route. {mid.trim() !== '' ? 'Enter a valid Starknet address.' : ''}</span>}
            </label>
          )}
          {kind === 'withdraw' && <Options fee={fee} setFee={setFee} via={via} setVia={setVia} ledger={stark.configured} />}
          <Disclosure />
          {a.error && <p role="alert" className="text-[12px] text-[#ff9b86]">{a.error}</p>}
          {a.busy ? <Progress step={a.step} /> : kind === 'deposit' || link.address !== undefined || via === 'feed' ? (
            <button className={primaryBtn + ' w-full'} disabled={!ready} onClick={() => void create()}>{kind === 'deposit' ? 'Create route' : 'Sign and start route'}</button>
          ) : null}
          <Resume ctx={ctx} kind={kind} open={setRouteId} />
          {kind === 'deposit' && <Recover ctx={ctx} />}
        </div>
      )}
    </Modal>
  );
}
