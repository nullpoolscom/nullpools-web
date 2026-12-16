import type { Hex } from 'viem';
import type { LogLine, RouteRecord } from './types';

const KEY = 'nullpools.routes.v1';
const MAX = 50;
type Store = Record<string, RouteRecord[]>;

let memory: Store = {};
const listeners = new Set<() => void>();

function read(): Store {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Store) : memory;
  } catch {
    return memory;
  }
}
function write(all: Store) {
  memory = all;
  try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage unavailable: the memory copy keeps this tab working */ }
  listeners.forEach((l) => l());
}

export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const k = (account: Hex) => account.toLowerCase();

let snapshotCache: { raw: string; value: Store } | null = null;
/** Stable snapshot for useSyncExternalStore: the same object until the stored text changes. */
export function snapshot(): Store {
  let raw = '';
  try { raw = window.localStorage.getItem(KEY) ?? ''; } catch { raw = JSON.stringify(memory); }
  if (!snapshotCache || snapshotCache.raw !== raw) snapshotCache = { raw, value: read() };
  return snapshotCache.value;
}

export function listRoutes(account: Hex): RouteRecord[] {
  return read()[k(account)] ?? [];
}
export function getRoute(account: Hex, id: string): RouteRecord | undefined {
  return listRoutes(account).find((r) => r.id === id);
}
export function saveRoute(rec: RouteRecord): RouteRecord {
  const all = read();
  const key = k(rec.account);
  all[key] = [rec, ...(all[key] ?? []).filter((r) => r.id !== rec.id)].slice(0, MAX);
  write({ ...all });
  return rec;
}
/** Index for the next one-time wallet. Indices are never reused, so a lost record cannot collide with a new one. */
export function nextWalletIndex(account: Hex): number {
  const used = listRoutes(account).map((r) => r.walletIndex ?? -1);
  return Math.max(-1, ...used) + 1;
}

export function withLog(rec: RouteRecord, text: string, level: LogLine['level'] = 'info', at = Date.now()): RouteRecord {
  const last = rec.log[rec.log.length - 1];
  if (last && last.text === text) return rec;
  return { ...rec, log: [...rec.log, { at, text, level }].slice(-200) };
}

export function clearRoutesForTest() { memory = {}; snapshotCache = null; try { window.localStorage.removeItem(KEY); } catch { /* none */ } listeners.clear(); }
