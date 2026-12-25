import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { activeEvmChains } from '../../lib/evmChains';
import type { ChainStatus } from './activation';
import type { AppCtx } from './ctx';
import { ChainLogo, PageTitle, Spinner, inputClass, secondaryBtn, subCard } from './kit';

const LABEL: Record<ChainStatus, string> = { checking: 'Checking', active: 'Deployed', inactive: 'Not deployed', unknown: "Can't reach RPC" };

/** Display order for the Chains page, biggest first. Chains missing here go last in registry order. */
const RANK = [
  'ethereum', 'bnb', 'base', 'arbitrum', 'hyperevm', 'polygon', 'optimism', 'avalanche', 'linea', 'mantle',
  'sonic', 'unichain', 'gnosis', 'celo', 'berachain', 'scroll', 'ink', 'monad', 'worldchain', 'cronos',
  'sei', 'kaia', 'katana', 'mode', 'zora', 'taiko', 'manta', 'fraxtal', 'soneium', 'opbnb',
  'moonbeam', 'moonriver', 'aurora', 'flare', 'core', 'plasma', 'arc', 'stable', 'apechain', 'elysium', 'robinhood',
];

export default function ChainsSection({ ctx }: { ctx: AppCtx }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rows = activeEvmChains.filter((c) => !needle || c.name.toLowerCase().includes(needle) || String(c.chainId) === needle);
    // Big chains first (Ethereum on top). Deployed chains move up right behind the two biggest chains, so the first rows
    // always hold the deployed chains plus the biggest ones. The sort is stable, so ties keep rank order.
    const key = (c: (typeof rows)[number]) => {
      const i = RANK.indexOf(c.id);
      const rank = i === -1 ? RANK.length : i;
      return ctx.activation.of(c) === 'active' ? Math.min(rank, 1.5) : rank;
    };
    return [...rows].sort((a, b) => key(a) - key(b));
  }, [q, ctx.activation]);
  const activeCount = ctx.activation.active.length;

  return (
    <div>
      <PageTitle title="Chains" subtitle="The pool lives at the same address on every chain. If a chain you want is not deployed yet, you can deploy it from your wallet." action={<button className={secondaryBtn} onClick={() => ctx.activation.refresh()}><RefreshCw size={15} />Check again</button>} />
      <div className={`${subCard} mb-5 p-5 text-[12px] leading-6 text-[#9d96b2]`}>
        <p><b className="text-[#e9e4f5]">How deploying works.</b> Deploying on a chain sends three fixed contracts from your wallet. You pay the deployment gas once. The code and the address are identical everywhere, so nobody can slip in a different contract, and the person who deploys gets no special rights. Before anything is sent, the app tests that the chain can run the contracts.</p>
        <p className="mt-2 text-[11px] text-[#7d768f]">{activeCount} of {activeEvmChains.length} chains deployed.</p>
      </div>
      <label className="relative mb-4 block"><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#746d89]" /><input className={`${inputClass} pl-10`} placeholder="Search a chain or chain ID" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((c) => {
          const st = ctx.activation.of(c);
          return (
            <li key={c.id} className={`${subCard} flex items-center gap-3 p-3.5`}>
              <ChainLogo chain={c} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{c.name}</p>
                <p className={`text-[10px] ${st === 'active' ? 'text-[#a3f0a3]' : 'text-[#8b8499]'}`}>{st === 'checking' ? <span className="inline-flex items-center gap-1.5"><Spinner />{LABEL[st]}</span> : LABEL[st]} · ID {c.chainId}</p>
              </div>
              {st === 'active' && c.explorerUrl && c.vault && <a aria-label={`${c.name} explorer`} className="text-[#8b8499] hover:text-white" href={`${c.explorerUrl}/address/${c.vault}`} target="_blank" rel="noreferrer"><ExternalLink size={14} /></a>}
              {st === 'active' ? <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={() => { ctx.setChain(c); ctx.go('swap'); }}>Open</button>
                : st === 'inactive' ? <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={() => ctx.activate(c)}>Deploy</button>
                : st === 'unknown' ? <button className={secondaryBtn + ' !px-3 !py-2 text-[12px]'} onClick={() => ctx.activation.refresh(c)}>Retry</button> : null}
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="mt-4 text-[12px] text-[#8b8499]">No chain matches that search.</p>}
    </div>
  );
}
