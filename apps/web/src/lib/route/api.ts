import type { ExchangeCurrency } from './plan';
import type { RouteAsset } from './types';

const API = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '/api';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}/swap-route${path}`, { ...init, headers: { 'content-type': 'application/json', ...init?.headers }, cache: 'no-store' });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(typeof (body as { error?: unknown })?.error === 'string' ? (body as { error: string }).error : `Request failed (${res.status}).`);
  return body as T;
}

const pair = (a: RouteAsset, b: RouteAsset) => ({ tickerFrom: a.ticker, networkFrom: a.network, tickerTo: b.ticker, networkTo: b.network });
const post = (path: string, body: unknown, method = 'POST') => ({ method, body: JSON.stringify(body) });

export interface ExchangeOrder { id: string; depositAddress: string; payoutAddress: string | null; fromAmount: string | null; toAmount: string | null; status: string | null }
export interface ExchangeState { id: string; status: string; finished: boolean; failed: boolean; payinHash: string | null; payoutHash: string | null; amountFrom: string | null; amountTo: string | null }
export interface Range { min: string | null; max: string | null }

export interface RouteApi {
  configured(): Promise<boolean>;
  currencies(): Promise<ExchangeCurrency[]>;
  range(from: RouteAsset, to: RouteAsset): Promise<Range>;
  estimate(from: RouteAsset, to: RouteAsset, amount: string): Promise<string>;
  create(p: { from: RouteAsset; to: RouteAsset; amount: string; addressTo: string; refund?: string }): Promise<ExchangeOrder>;
  confirm(id: string, p: { txFrom: string; depositAddress: string; targetAddress: string }): Promise<void>;
  state(id: string): Promise<ExchangeState>;
}

export const routeApi: RouteApi = {
  async configured() { return (await call<{ configured: boolean }>('/status')).configured; },
  async currencies() { return (await call<{ currencies: ExchangeCurrency[] }>('/currencies')).currencies; },
  range: (a, b) => call<Range>('/range', post('/range', pair(a, b))),
  async estimate(a, b, amount) { return (await call<{ toAmount: string }>('/estimate', post('/estimate', { ...pair(a, b), amount }))).toAmount; },
  create: (p) => call<ExchangeOrder>('/exchanges', post('/exchanges', { ...pair(p.from, p.to), amount: p.amount, addressTo: p.addressTo, ...(p.refund ? { userRefundAddress: p.refund } : {}) })),
  async confirm(id, p) { await call(`/exchanges/${encodeURIComponent(id)}/confirm`, post('', p, 'PUT')); },
  state: (id) => call<ExchangeState>(`/exchanges/${encodeURIComponent(id)}`),
};
