import { useState } from 'react';
import { isAddress, type Address } from 'viem';
import { readTokenMeta, type TokenMeta } from '../../lib/vault/chain';
import type { AppCtx } from './ctx';
import { publicClientFor } from './data';
import { ChainPicker, Modal, PreviewBanner, Spinner, TokenLogo, fieldLabel, inputClass, primaryBtn, secondaryBtn } from './kit';

export default function CreateMarketDialog({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { chain, setChain } = ctx;
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [metaA, setMetaA] = useState<TokenMeta | null>(null);
  const [metaB, setMetaB] = useState<TokenMeta | null>(null);
  const [busy, setBusy] = useState<'a' | 'b' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const read = async (which: 'a' | 'b') => {
    setErr(null); setBusy(which);
    try {
      const pub = publicClientFor(chain);
      const addr = (which === 'a' ? a : b).trim();
      if (!pub || !isAddress(addr, { strict: false })) throw new Error('Paste a valid token address.');
      const m = await readTokenMeta(pub, addr as Address, chain.nativeSymbol);
      (which === 'a' ? setMetaA : setMetaB)(m);
    } catch (e) { setErr(e instanceof Error ? e.message.split('\n')[0] ?? 'Could not read that token.' : 'Could not read that token.'); } finally { setBusy(null); }
  };
  const field = (which: 'a' | 'b', value: string, set: (v: string) => void, meta: TokenMeta | null) => (
    <div>
      <span className={fieldLabel}>Token {which.toUpperCase()} contract</span>
      <div className="flex gap-2"><input className={inputClass} placeholder="0x…" spellCheck={false} value={value} onChange={(e) => { set(e.target.value); (which === 'a' ? setMetaA : setMetaB)(null); }} /><button className={secondaryBtn} disabled={busy !== null} onClick={() => void read(which)}>{busy === which ? <Spinner /> : 'Read'}</button></div>
      {meta && <p className="mt-2 flex items-center gap-2 text-[12px] text-[#a3f0a3]"><TokenLogo symbol={meta.symbol} chain={chain} size={20} />{meta.symbol} · {meta.decimals} decimals</p>}
    </div>
  );
  return (
    <Modal title="Create market" subtitle="Pick a chain and two tokens. The market itself opens once the liquidity contract is live." onClose={onClose}>
      <div className="space-y-5">
        <PreviewBanner>Reading tokens works. Creating the market is disabled until the factory contract is deployed.</PreviewBanner>
        <ChainPicker value={chain} onChange={setChain} />
        {field('a', a, setA, metaA)}
        {field('b', b, setB, metaB)}
        {err && <p role="alert" className="text-[12px] text-[#ff9b86]">{err}</p>}
        <button className={primaryBtn + ' w-full'} disabled title="The factory contract is not deployed yet">Create market</button>
      </div>
    </Modal>
  );
}
