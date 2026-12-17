import { useEffect, useState } from 'react';
import type { EvmChainInfo } from '../../lib/evmChains';
import type { StarknetLink } from '../../lib/starknet/ledgerWallet';
import type { ShadowAccount } from '../../lib/mldsa/orders';
import type { VaultView, WalletLink } from './data';
import type { ActivationView } from './activation';
import type { MarketsView } from './markets';
import type { useShadowAccount } from './useShadowAccount';

export type Section = 'overview' | 'swap' | 'liquidity' | 'markets' | 'orders' | 'feed' | 'chains' | 'network' | 'account';
export type DialogKind = 'deposit' | 'withdraw' | 'transfer-deposit' | 'route-deposit' | 'route-withdraw' | 'create-market' | null;

export interface AppCtx {
  chain: EvmChainInfo;
  setChain: (c: EvmChainInfo) => void;
  acct: ReturnType<typeof useShadowAccount>;
  account: ShadowAccount | null;
  view: VaultView;
  markets: MarketsView;
  activation: ActivationView;
  /** Opens the dialog that lets the user deploy the pool on a chain from their wallet. */
  activate: (c: EvmChainInfo) => void;
  link: WalletLink;
  stark: StarknetLink;
  go: (s: Section) => void;
  open: (d: DialogKind) => void;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}
