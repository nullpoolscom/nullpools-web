import { RefreshCw } from 'lucide-react';
import { explorerTxUrl } from '../../lib/evmChains';
import { shortHex } from '../../lib/vault/format';
import { AccountGate } from './AccountSection';
import type { AppCtx } from './ctx';
import { ChainPicker, NotDeployed, PageTitle, Progress, codeClass, secondaryBtn, subCard } from './kit';
import { useOrders } from './orders';

const BADGE = { open: 'text-[#a3f0a3] border-[#a3f0a3]/30', closed: 'text-[#cfc8e4] border-white/20', expired: 'text-[#ffb49b] border-[#ff8d70]/30' } as const;
const WORD = { open: 'Open', closed: 'Done', expired: 'Expired' } as const;

export default function OrdersSection({ ctx }: { ctx: AppCtx }) {
  const { chain, setChain, account, view, link, stark } = ctx;
  const o = useOrders(chain, account, view, link, stark);
  if (!account) return <div><PageTitle title="Orders" /><AccountGate ctx={ctx} /></div>;
  return (
    <div>
      <PageTitle title="Orders" subtitle="Everything you signed on this chain, from the relayer feed and this browser." action={<div className="flex items-end gap-3"><div className="w-[220px]"><ChainPicker label="" value={chain} onChange={setChain} /></div><button className={secondaryBtn} onClick={o.refresh} aria-label="Refresh"><RefreshCw size={15} /></button></div>} />
      {o.error && <p className="mb-4 text-[12px] text-[#ff9b86]">{o.error}</p>}
      {o.action.busy && <div className="mb-4"><Progress step={o.action.step} /></div>}
      {o.action.error && <p role="alert" className="mb-4 text-[12px] text-[#ff9b86]">{o.action.error}</p>}
      {o.action.done && <p className="mb-4 text-[12px] text-[#a3f0a3]">{o.action.done.message}{o.action.done.hash && explorerTxUrl(chain, o.action.done.hash) ? <> <a className="underline" href={explorerTxUrl(chain, o.action.done.hash) ?? undefined} target="_blank" rel="noreferrer">{shortHex(o.action.done.hash)}</a></> : null}</p>}
      {o.orders === null ? <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>{chain.vault ? <Progress step="Loading orders" /> : <NotDeployed ctx={ctx} center />}</div> : o.orders.length === 0 ? <div className={`${subCard} p-8 text-center text-sm text-[#8b8499]`}>No orders on {chain.name} yet. Sign a swap or withdraw and it shows up here.</div> : (
        <ul className="space-y-3">
          {o.orders.map((ord) => {
            const st = o.states[ord.id] ?? 'open';
            const l = o.label(ord);
            return (
              <li key={ord.id} className={`${subCard} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}>
                <div className="min-w-0"><p className="text-sm font-semibold">{l.title}</p><p className="mt-0.5 text-[11px] text-[#9d96b2]">{l.detail} · {new Date(ord.createdAt * 1000).toLocaleString()}</p><p className={`${codeClass} mt-1 text-[#7d768f]`}>{shortHex(ord.id, 10, 6)}</p></div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${BADGE[st]}`}>{WORD[st]}</span>
                  {st === 'open' && <><button className={secondaryBtn} disabled={o.action.busy || !link.address} title={link.address ? undefined : 'Connect a wallet to cancel on chain'} onClick={() => void o.cancel(ord)}>Cancel on chain</button>{stark.configured && <button className={secondaryBtn} disabled={o.action.busy} onClick={() => void o.cancelLedger(ord)}>Cancel on ledger</button>}</>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!link.address && <p className="mt-4 text-[10px] text-[#7d768f]">Cancelling on chain uses an EVM wallet. Swaps and withdrawals through the feed do not need one.</p>}
    </div>
  );
}
