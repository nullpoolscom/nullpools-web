import { useCallback, useState } from 'react';
import type { Address, Hex, PublicClient, WalletClient } from 'viem';
import type { EvmChainInfo } from '../../lib/evmChains';
import type { ShadowAccount } from '../../lib/mldsa/orders';
import { submitOrderCalldata, type OrderBody } from '../../lib/starknet/ledgerCodec';
import type { StarknetLink } from '../../lib/starknet/ledgerWallet';
import { postOrder } from '../../lib/vault/api';
import { selfRelay } from '../../lib/vault/chain';
import { shortHex } from '../../lib/vault/format';
import { toFeedBody, type OrderContext, type signSwap, type signWithdraw } from '../../lib/vault/trade';
import { saveLocalOrder } from './localOrders';
import { publicClientFor, type VaultView, type WalletLink } from './data';
import type { ActionDone } from './kit';

export type Signed = ReturnType<typeof signWithdraw> | ReturnType<typeof signSwap>;
export type Delivery = 'feed' | 'ledger' | 'self';

export const FEE_CHOICES = [
  { bps: 10n, label: '0.1%', hint: 'Default' },
  { bps: 30n, label: '0.3%', hint: 'Faster pickup' },
  { bps: 100n, label: '1%', hint: 'Maximum' },
] as const;

export const DELIVERY_LABEL: Record<Delivery, string> = { feed: 'Relayer feed', ledger: 'Starknet ledger', self: 'Execute myself' };

/** Runs one async action and keeps its busy, error, step and done state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [done, setDone] = useState<ActionDone | null>(null);
  const run = useCallback(async (fn: (step: (s: string) => void) => Promise<ActionDone>) => {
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
  const reset = useCallback(() => { setError(null); setDone(null); setStep(null); }, []);
  return { busy, error, step, done, run, reset };
}

export interface SendEnv {
  chain: EvmChainInfo;
  account: ShadowAccount;
  view: VaultView;
  link: WalletLink;
  stark: StarknetLink;
  getWallet: () => Promise<WalletClient>;
  step: (s: string) => void;
}

/** Remembers the order locally, then hands it to the chosen delivery path. */
export async function sendSigned(env: SendEnv, via: Delivery, signed: Signed, feeBps: bigint): Promise<ActionDone> {
  const { chain, account, view, link, stark } = env;
  if (!chain.vault) throw new Error('The vault is not deployed on this chain yet.');
  const ctx: OrderContext = { account, chainId: chain.chainId, vault: chain.vault, feeBps };
  const body = toFeedBody(ctx, signed) as unknown as OrderBody;
  saveLocalOrder(account.accountId, {
    id: signed.digest, kind: signed.kind, chainId: chain.chainId, vault: chain.vault, account: account.accountId,
    order: body.order, relayerFee: body.order.relayerFee ?? '0', deadline: Number(body.order.deadline), createdAt: Math.floor(Date.now() / 1000), reportedTx: null,
  });

  if (via === 'feed') {
    env.step('Sending to the relayer feed');
    const order = await postOrder(body as unknown as Record<string, unknown>);
    view.refresh();
    return { message: `Signed and sent to the relayer feed (${shortHex(order.id)}). It runs when a relayer picks it up.` };
  }
  if (via === 'ledger') {
    if (!stark.configured) throw new Error('The Starknet ledger is not deployed yet. Use the relayer feed instead.');
    env.step('Confirm in your Starknet wallet');
    const hash = await stark.post('submit_order', submitOrderCalldata(body));
    view.refresh();
    return { message: 'Posted to the Starknet ledger. Relayers read it from there.', hash };
  }
  const pub: PublicClient | null = publicClientFor(chain);
  if (!pub || !link.address) throw new Error('Connect a wallet first.');
  env.step('Confirm the transaction in your wallet');
  const wallet = await env.getWallet();
  const hash = await selfRelay(pub, wallet, { vault: chain.vault, owner: link.address as Address, keyBlob: account.keyBlob, keyRegistered: view.keyRegistered, signed });
  view.refresh();
  return { message: 'Executed from your wallet.', hash };
}

export type HexString = Hex;
