import type { Address, Hex } from 'viem';

export interface RouteAsset { ticker: string; network: string }
export const assetKey = (a: RouteAsset) => `${a.ticker}:${a.network}`;

export type RouteKind = 'deposit' | 'withdraw';
export type RouteStage =
  | 'created'        // orders exist, nothing sent yet
  | 'awaiting_funds' // deposit: waiting for the user's transfer to the exchange
  | 'sending'        // withdraw: signed order delivered, waiting for a relayer to run it
  | 'swapping'       // the exchange is working
  | 'vault_deposit'  // deposit: funds are in the one-time wallet, depositing into the vault
  | 'done'
  | 'failed';

export interface RouteLeg {
  orderId: string;
  from: RouteAsset;
  to: RouteAsset;
  depositAddress: string;
  payoutAddress: string;
  amountIn: string;
  expectedOut: string | null;
  status: string;
  payinHash: string | null;
  payoutHash: string | null;
}

export interface LogLine { at: number; text: string; level: 'info' | 'ok' | 'warn' | 'error' }

/** Everything the screen and the resume logic need. It never holds a seed, key or signature. */
export interface RouteRecord {
  id: string;
  kind: RouteKind;
  createdAt: number;
  chainId: number;
  account: Hex;
  /** Deposit only: the one-time wallet that receives the exchange payout and calls the vault. */
  walletIndex: number | null;
  walletAddress: Address | null;
  /** Native amount credited to the vault (deposit) or sent out of it (withdraw), as a decimal string. */
  amount: string;
  /** Where the final payout lands: the one-time wallet (deposit leg end) or the user's address (withdraw). */
  finalTo: string;
  legs: RouteLeg[];
  stage: RouteStage;
  /** Deposit: tx that put the funds in the vault. */
  vaultTx: Hex | null;
  /** Withdraw: order id on the relayer feed. */
  feedOrderId: string | null;
  log: LogLine[];
  error: string | null;
}
