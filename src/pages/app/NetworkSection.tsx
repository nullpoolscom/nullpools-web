import { formatEther, isAddress, type Address } from 'viem';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { activeEvmChains, starknetLedger } from '../../lib/evmChains';
import { RELAYER_RUN_COMMANDS, buildRelayerEnv } from '../../lib/relayerConfig';
import { activeSelection, gasStatus, requiredGasBalance, type GasStatus } from '../../lib/relayerGas';
import { loadRelayerAddress, loadSelectedChains, purgeLegacyKey, saveRelayerAddress, saveSelectedChains } from '../../lib/relayerStore';
import { createPublicClient, http } from 'viem';
import type { EvmChainInfo } from '../../lib/evmChains';
import { ChainLogo, PageTitle, Spinner, codeClass, fieldLabel, inputClass, primaryBtn, secondaryBtn, subCard } from './kit';

interface Reading { balance: bigint | null; required: bigint | null; error: string | null; loading: boolean }
const empty: Reading = { balance: null, required: null, error: null, loading: false };

async function readChain(chain: EvmChainInfo, address: Address): Promise<Reading> {
  if (!chain.rpcUrl) return { ...empty, error: 'No public RPC configured yet' };
  try {
    const client = createPublicClient({ transport: http(chain.rpcUrl, { timeout: 12_000 }) });
    const [balance, gasPrice] = await Promise.all([client.getBalance({ address }), client.getGasPrice()]);
    return { balance, required: requiredGasBalance(gasPrice, chain.l2), error: null, loading: false };
  } catch {
    return { ...empty, error: 'RPC unreachable. Try again.' };
  }
}

const short = (wei: bigint) => { const v = Number(formatEther(wei)); return v === 0 ? '0' : v < 0.0001 ? '<0.0001' : v.toLocaleString('en-US', { maximumFractionDigits: v < 1 ? 5 : 3 }); };

function CopyBlock({ label, text }: { label: string; text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between"><span className={fieldLabel + ' mb-0'}>{label}</span><button className="inline-flex items-center gap-1.5 text-[11px] text-[#b5aecb] hover:text-white" onClick={() => { void navigator.clipboard?.writeText(text); setOk(true); window.setTimeout(() => setOk(false), 1400); }}>{ok ? <Check size={13} /> : <Copy size={13} />}{ok ? 'Copied' : 'Copy'}</button></div>
      <pre className={`${codeClass} overflow-x-auto whitespace-pre rounded-xl border border-white/[.09] bg-black/30 p-4 text-[11px] leading-6 text-[#d8e3d3]`}>{text}</pre>
    </div>
  );
}

export default function NetworkSection() {
  const [address, setAddress] = useState<Address | null>(() => loadRelayerAddress());
  const [draft, setDraft] = useState<string>(() => loadRelayerAddress() ?? '');
  const [selected, setSelected] = useState<string[]>(() => loadSelectedChains());
  const [readings, setReadings] = useState<Record<string, Reading>>({});
  useEffect(() => purgeLegacyKey(), []);
  const valid = isAddress(draft.trim(), { strict: false });

  const refresh = useCallback(async () => {
    if (!address) return;
    setReadings(Object.fromEntries(activeEvmChains.map((c) => [c.id, { ...empty, loading: true }])));
    await Promise.all(activeEvmChains.map(async (c) => { const r = await readChain(c, address); setReadings((p) => ({ ...p, [c.id]: r })); }));
  }, [address]);
  useEffect(() => { void refresh(); }, [refresh]);

  const statuses = useMemo(() => Object.fromEntries(activeEvmChains.map((c) => [c.id, gasStatus(readings[c.id]?.balance ?? null, readings[c.id]?.required ?? null)])) as Record<string, GasStatus>, [readings]);
  const serving = useMemo(() => activeSelection(selected, statuses), [selected, statuses]);
  const servingChains = activeEvmChains.filter((c) => serving.includes(c.id));

  const toggle = (id: string) => setSelected((cur) => { const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]; saveSelectedChains(next); return next; });
  const save = () => { const a = draft.trim() as Address; saveRelayerAddress(a); setAddress(a); };

  return (
    <div>
      <PageTitle title="Network" subtitle="Run a relayer. Anyone can. A relayer carries signed orders to the vault and earns the fee users signed into them." />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className={`${subCard} p-5 sm:p-6`}>
          <h2 className="np-display text-lg font-semibold tracking-[-.03em]">1. Your relayer wallet</h2>
          <p className="mt-1.5 text-[11px] leading-5 text-[#9d96b2]">Create a fresh wallet that holds only gas money. Paste its public address here. The private key never touches this site.</p>
          <label className="mt-4 block"><span className={fieldLabel}>Public address</span><input className={inputClass} placeholder="0x…" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <div className="mt-3 flex gap-3"><button className={primaryBtn} disabled={!valid} onClick={save}>Check balances</button>{address && <button className={secondaryBtn} onClick={() => void refresh()}><RefreshCw size={15} />Refresh</button>}</div>
        </div>
        <div className={`${subCard} p-5 sm:p-6`}>
          <h2 className="np-display text-lg font-semibold tracking-[-.03em]">2. Choose chains</h2>
          <p className="mt-1.5 text-[11px] leading-5 text-[#9d96b2]">A chain counts once the wallet has enough gas for a few relayed actions.</p>
          <ul className="mt-4 space-y-2">
            {activeEvmChains.map((c) => {
              const r = readings[c.id] ?? empty; const st = statuses[c.id];
              return (
                <li key={c.id}><label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/[.08] bg-white/[.02] px-3 py-2.5 hover:bg-white/[.045]">
                  <input type="checkbox" className="size-4 accent-[#a78bfa]" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} />
                  <ChainLogo chain={c} size={22} /><span className="flex-1 text-[13px] font-semibold">{c.name}</span>
                  <span className="text-right text-[10px] text-[#8b8499]">{!address ? '' : r.loading ? <Spinner /> : r.error ? r.error : `${short(r.balance ?? 0n)} / ${short(r.required ?? 0n)} ${c.nativeSymbol}`}</span>
                  {address && !r.loading && !r.error && <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st === 'ok' ? 'border-[#a3f0a3]/30 text-[#a3f0a3]' : 'border-[#ff8d70]/30 text-[#ffb49b]'}`}>{st === 'ok' ? 'Funded' : 'Needs gas'}</span>}
                </label></li>
              );
            })}
          </ul>
          <p className="mt-3 text-[10px] text-[#7d768f]">More chains coming soon.</p>
        </div>
      </div>
      <div className={`${subCard} mt-5 space-y-5 p-5 sm:p-6`}>
        <h2 className="np-display text-lg font-semibold tracking-[-.03em]">3. Run it on your server</h2>
        {servingChains.length === 0 ? <p className="text-[12px] text-[#8b8499]">Fund the wallet and tick at least one chain. The setup file appears here.</p> : <><CopyBlock label=".env" text={buildRelayerEnv(servingChains)} /><CopyBlock label="Commands" text={RELAYER_RUN_COMMANDS} /></>}
      </div>
      <div className={`${subCard} mt-5 flex items-start gap-4 p-5`}>
        <img src={starknetLedger.logo} alt="" width={30} height={30} className="rounded-full" />
        <div className="text-[12px] leading-6 text-[#9d96b2]"><b className="text-[#e9e4f5]">Starknet ledger.</b> An optional public mailbox where users post signed orders. Relayers read it over a public Starknet RPC and verify every signature themselves. It holds no funds.{' '}<span className={`${codeClass} break-all`}>{starknetLedger.address ?? 'Not deployed yet.'}</span></div>
      </div>
    </div>
  );
}
