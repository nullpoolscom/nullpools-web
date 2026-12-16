import type { Hex } from 'viem';
import type { FeedOrder } from '../../lib/vault/api';

const KEY = 'nullpools.orders.v1';
const MAX = 100;

type Store = Record<string, FeedOrder[]>;

function read(): Store {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

/** Orders this browser posted, so they stay visible even when they only went to the Starknet ledger. */
export function loadLocalOrders(account: Hex, chainId: number): FeedOrder[] {
  return (read()[account.toLowerCase()] ?? []).filter((o) => o.chainId === chainId);
}

export function saveLocalOrder(account: Hex, order: FeedOrder): void {
  try {
    const all = read();
    const key = account.toLowerCase();
    const next = [order, ...(all[key] ?? []).filter((o) => o.id !== order.id)].slice(0, MAX);
    all[key] = next;
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: the order list just won't persist */
  }
}
