import { BaseError, ContractFunctionRevertedError, bytesToHex, hexToBytes, type Address, type Hex, type PublicClient, type WalletClient } from 'viem';
import { prepareKeyBlob } from '../mldsa/prepareKey';
import { NATIVE_TOKEN, vaultAbi } from './abi';
import type { RelayableOrder } from './api';
import { VAULT_FUNCTION } from './trade';

/** Used to dry-run an order before a wallet is connected. Any address works: the vault does not care who submits. */
export const DRY_RUN_FROM = '0x000000000000000000000000000000000000dEaD' as Address;

/** Token the relayer fee is paid in. Pool orders name the side with `feeSide`. */
export function feeTokenOf(o: RelayableOrder): Address {
  switch (o.kind) {
    case 'withdraw': return o.order.token as Address;
    case 'swap':
    case 'poolSwap': return o.order.tokenIn as Address;
    default: return (Number(o.order.feeSide) === 0 ? o.order.token0 : o.order.token1) as Address;
  }
}

/** Every token an order mentions, so the page can name them. */
export function tokensOf(o: RelayableOrder): Address[] {
  const f = o.order;
  return [f.token, f.tokenIn, f.tokenOut, f.token0, f.token1].filter((t): t is string => typeof t === 'string').map((t) => t as Address);
}

/** Plain wording for the vault's custom errors, shown when a dry run reverts. */
export const REVERT_TEXT: Record<string, string> = {
  SlippageExceeded: 'The price moved, so the minimum amount out can no longer be met',
  NonceUsed: 'Already executed or cancelled',
  Expired: 'The order has expired',
  WrongRelayer: 'Reserved for another relayer',
  InsufficientBalance: 'The account balance is too low for this order',
  FeeTooHigh: 'The relayer fee is too high',
  BadSignature: 'The signature does not verify',
  PublicKeyMismatch: 'The public key does not match the account',
  KeyNotRegistered: 'The account key is not registered on this chain',
  BadKeyBlob: 'The account key data is invalid',
  NoPool: 'The pool does not exist',
  LiquidityTooLow: 'The pool has too little liquidity',
  ReserveTooLarge: 'The pool reserve would be too large',
  SameToken: 'Both tokens are the same',
  ZeroAmount: 'The amount is zero',
  UnsortedTokens: 'The tokens are not in order',
  PoolExists: 'The pool already exists',
  NotCreator: 'Only the pool creator can do this',
  NothingToClaim: 'Nothing to claim',
  BadFeeSide: 'Invalid fee side',
};

/** The reason a contract call reverted, in words: the vault's error name when it can be read, else the first line of the message. */
export function revertReason(e: unknown): string {
  if (e instanceof BaseError) {
    const hit = e.walk((x) => x instanceof ContractFunctionRevertedError);
    const name = hit instanceof ContractFunctionRevertedError ? hit.data?.errorName : undefined;
    if (name) return REVERT_TEXT[name] ?? name;
  }
  return (e instanceof Error ? e.message.split('\n')[0] : undefined) || 'Could not check';
}

export type Inspection =
  | { status: 'ready'; request: Record<string, unknown>; gas: bigint; gasPrice: bigint; feeToken: Address; fee: bigint }
  /** `final` marks a revert the contract itself reported (not a network hiccup), so the order cannot run as it stands. */
  | { status: 'taken' | 'expired' | 'reserved' | 'reverts'; reason: string; final?: boolean };

/** Dry-runs one order as `from`. Never throws on a bad order: it says why the order cannot be executed. */
export async function inspectOrder(pub: PublicClient, vault: Address, o: RelayableOrder, from: Address, nowSec: number, hasWallet: boolean): Promise<Inspection> {
  if (o.deadline - nowSec < 20) return { status: 'expired', reason: 'About to expire' };
  const restricted = o.order.relayer as Address;
  if (restricted.toLowerCase() !== NATIVE_TOKEN && restricted.toLowerCase() !== from.toLowerCase()) return { status: 'reserved', reason: hasWallet ? 'Reserved for another relayer' : 'Reserved for one relayer' };
  const used = await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'nonceUsed', args: [o.account, BigInt(o.order.nonce!)] });
  if (used) return { status: 'taken', reason: 'Already executed or cancelled' };

  const registered = await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'keyOf', args: [o.account] });
  const keyBlob: Hex = registered.toLowerCase() === NATIVE_TOKEN ? bytesToHex(prepareKeyBlob(hexToBytes(o.publicKey))) : '0x';
  const order = Object.fromEntries(Object.entries(o.order).map(([k, v]) => [k, /^\d+$/.test(v) && k !== 'account' ? BigInt(v) : v]));
  const base = { address: vault, abi: vaultAbi, account: from } as const;
  const request: Record<string, unknown> = o.kind === 'swap'
    ? { ...base, functionName: 'swap', args: [order, o.route!.target, o.route!.data, keyBlob, o.signature] }
    : { ...base, functionName: VAULT_FUNCTION[o.kind], args: [order, keyBlob, o.signature] };
  try {
    const [gas, gasPrice] = await Promise.all([pub.estimateContractGas(request as never), pub.getGasPrice()]);
    return { status: 'ready', request, gas, gasPrice, feeToken: feeTokenOf(o), fee: BigInt(o.order.relayerFee!) };
  } catch (e) {
    return { status: 'reverts', reason: revertReason(e), final: e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError) instanceof ContractFunctionRevertedError };
  }
}

/** Sends a dry-run order from the connected wallet and waits for it. The fee in the order is paid to that wallet. */
export async function executeInspected(pub: PublicClient, wallet: WalletClient, ready: Extract<Inspection, { status: 'ready' }>): Promise<Hex> {
  const hash = await wallet.writeContract({ ...ready.request, gas: (ready.gas * 12n) / 10n, chain: wallet.chain ?? null } as never);
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction reverted.');
  return hash;
}
