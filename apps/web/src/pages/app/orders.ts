import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Hex } from 'viem';
import { cancelOrderCalldata } from '../../lib/starknet/ledgerCodec';
import type { StarknetLink } from '../../lib/starknet/ledgerWallet';
import type { EvmChainInfo } from '../../lib/evmChains';
import type { ShadowAccount } from '../../lib/mldsa/orders';
import { listOrders, type FeedOrder } from '../../lib/vault/api';
import { cancelOnChain, isNonceUsed } from '../../lib/vault/chain';
import { formatAmount, shortHex } from '../../lib/vault/format';
import { signCancel } from '../../lib/vault/trade';
import { loadLocalOrders } from './localOrders';
import { publicClientFor, useWalletClient, type VaultView, type WalletLink } from './data';
import { useAction } from './actions';

export type OrderState = 'open' | 'closed' | 'expired';

/** The user's orders on one chain, merged from the relayer feed and this browser, with live on-chain state. */
export function useOrders(chain: EvmChainInfo, account: ShadowAccount | null, view: VaultView, link: WalletLink, stark: StarknetLink) {
  const [orders, setOrders] = useState<FeedOrder[] | null>(null);
  const [states, setStates] = useState<Record<string, OrderState>>({});
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const a = useAction();
  const getWallet = useWalletClient(link, chain);

  useEffect(() => {
    if (!account || !chain.vault) { setOrders(null); return; }
    let cancelled = false;
    void (async () => {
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
        if (!cancelled) setError(e instanceof Error ? e.message.split('\n')[0] ?? 'Could not load orders.' : 'Could not load orders.');
      }
    })();
    return () => { cancelled = true; };
  }, [account, chain, tick]);

  useEffect(() => { const id = window.setInterval(() => setTick((t) => t + 1), 10_000); return () => window.clearInterval(id); }, []);

  const label = useMemo(() => (o: FeedOrder) => {
    const t = (addr?: string) => (addr ? view.tokens.find((x) => x.address.toLowerCase() === addr.toLowerCase()) : undefined);
    if (o.kind === 'withdraw') {
      const m = t(o.order.token);
      return { title: `Withdraw · ${m?.symbol ?? shortHex(o.order.token ?? '')}`, detail: `${m ? formatAmount(BigInt(o.order.amount!), m.decimals) : o.order.amount} ${m?.symbol ?? ''}`.trim() };
    }
    const sym = (addr?: string) => t(addr)?.symbol ?? shortHex(addr ?? '');
    const amt = (addr: string | undefined, v: string | undefined) => { const m = t(addr); return `${m ? formatAmount(BigInt(v ?? '0'), m.decimals) : v} ${m?.symbol ?? ''}`.trim(); };
    const pair = `${sym(o.order.token0)} / ${sym(o.order.token1)}`;
    switch (o.kind) {
      case 'poolSwap': return { title: `Pool swap · ${sym(o.order.tokenIn)} → ${sym(o.order.tokenOut)}`, detail: amt(o.order.tokenIn, o.order.amountIn) };
      case 'createMarket': return { title: `Create market · ${pair}`, detail: `${amt(o.order.token0, o.order.amount0)} + ${amt(o.order.token1, o.order.amount1)}` };
      case 'addLiquidity': return { title: `Add liquidity · ${pair}`, detail: `up to ${amt(o.order.token0, o.order.amount0Max)} + ${amt(o.order.token1, o.order.amount1Max)}` };
      case 'removeLiquidity': return { title: `Remove liquidity · ${pair}`, detail: `${o.order.shares} shares` };
      case 'claimFees': return { title: `Claim creator fees · ${pair}`, detail: 'Creator fees to your balance' };
      default: return { title: `Swap · ${sym(o.order.tokenIn)} → ${sym(o.order.tokenOut)}`, detail: amt(o.order.tokenIn, o.order.amountIn) };
    }
  }, [view]);

  const cancel = useCallback((o: FeedOrder) => a.run(async (step) => {
    const pub = publicClientFor(chain);
    if (!pub || !account || !chain.vault || !link.address) throw new Error('Connect a wallet first.');
    const nonce = BigInt(o.order.nonce!);
    const { signature } = signCancel({ account, chainId: chain.chainId, vault: chain.vault }, nonce);
    step('Confirm the transaction in your wallet');
    const wallet = await getWallet();
    const hash = await cancelOnChain(pub, wallet, { vault: chain.vault, owner: link.address, account: account.accountId, nonce, signature, keyBlob: account.keyBlob, keyRegistered: view.keyRegistered });
    setTick((t) => t + 1);
    return { message: 'Order cancelled on chain.', hash };
  }), [a, account, chain, getWallet, link.address, view.keyRegistered]);

  const cancelLedger = useCallback((o: FeedOrder) => a.run(async (step) => {
    if (!account || !chain.vault) throw new Error('Unlock your account first.');
    const nonce = BigInt(o.order.nonce!);
    const { signature } = signCancel({ account, chainId: chain.chainId, vault: chain.vault }, nonce);
    step('Confirm in your Starknet wallet');
    const hash = await stark.post('cancel_order', cancelOrderCalldata({ account: account.accountId, chainId: chain.chainId, nonce, signature: signature as Hex }));
    return { message: 'Cancel posted to the ledger. Relayers stop picking it up.', hash };
  }), [a, account, chain, stark]);

  return { orders, states, error, label, cancel, cancelLedger, action: a, refresh: () => setTick((t) => t + 1) };
}
