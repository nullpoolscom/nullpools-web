import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPublicClient, formatEther, http, type Hex } from 'viem';
import { Link } from 'wouter';
import { activeEvmChains, type EvmChainInfo } from '../lib/evmChains';
import {
  activeSelection,
  gasStatus,
  requiredGasBalance,
  type GasStatus,
} from '../lib/relayerGas';
import {
  createRelayerKey,
  deleteRelayerKey,
  loadRelayerKey,
  loadSelectedChains,
  relayerAddress,
  saveSelectedChains,
} from '../lib/relayerStore';
import './relayer.css';

interface ChainReading {
  balance: bigint | null;
  required: bigint | null;
  error: string | null;
  loading: boolean;
}

const emptyReading: ChainReading = { balance: null, required: null, error: null, loading: false };

function chainHue(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function fillPercent(balance: bigint | null, required: bigint | null): number {
  if (balance === null || required === null || required === 0n) return 0;
  return Math.min(100, Number((balance * 10_000n) / required) / 100);
}

function shortAmount(wei: bigint): string {
  const value = Number(formatEther(wei));
  if (value === 0) return '0';
  if (value < 0.0001) return '<0.0001';
  return value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 5 : 3 });
}

async function readChain(chain: EvmChainInfo, address: Hex): Promise<ChainReading> {
  if (!chain.rpcUrl) {
    return { balance: null, required: null, error: 'No public RPC configured yet', loading: false };
  }
  try {
    const client = createPublicClient({ transport: http(chain.rpcUrl, { timeout: 12_000 }) });
    const [balance, gasPrice] = await Promise.all([
      client.getBalance({ address }),
      client.getGasPrice(),
    ]);
    return {
      balance,
      required: requiredGasBalance(gasPrice, chain.l2),
      error: null,
      loading: false,
    };
  } catch {
    return { balance: null, required: null, error: 'RPC unreachable. Try again.', loading: false };
  }
}

export default function RelayerPage() {
  const [key, setKey] = useState<Hex | null>(() => loadRelayerKey());
  const [selected, setSelected] = useState<string[]>(() => loadSelectedChains());
  const [readings, setReadings] = useState<Record<string, ChainReading>>({});
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);

  const address = useMemo(() => (key ? relayerAddress(key) : null), [key]);

  const refresh = useCallback(async () => {
    if (!address) return;
    setReadings(
      Object.fromEntries(activeEvmChains.map((c) => [c.id, { ...emptyReading, loading: true }])),
    );
    await Promise.all(
      activeEvmChains.map(async (chain) => {
        const reading = await readChain(chain, address);
        setReadings((prev) => ({ ...prev, [chain.id]: reading }));
      }),
    );
  }, [address]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const statuses = useMemo(() => {
    const out: Record<string, GasStatus> = {};
    for (const chain of activeEvmChains) {
      const r = readings[chain.id] ?? emptyReading;
      out[chain.id] = gasStatus(r.balance, r.required);
    }
    return out;
  }, [readings]);

  const servedChains = useMemo(() => activeSelection(selected, statuses), [selected, statuses]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id];
      saveSelectedChains(next);
      return next;
    });
  }

  function onCreate() {
    setKey(createRelayerKey());
    setShowKey(false);
  }

  function onDelete() {
    if (!window.confirm('Delete the relayer key from this browser? Back it up first if it holds funds.')) return;
    deleteRelayerKey();
    setKey(null);
    setSelected([]);
    setReadings({});
    setShowKey(false);
  }

  async function copyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  const funded = activeEvmChains.filter((c) => statuses[c.id] === 'ok').length;

  return (
    <main className="relayer">
      <header className="rl-nav">
        <Link href="/" className="rl-brand">
          <img src="/nullpools-logo.png" alt="" width={26} height={26} />
          <span>Nullpools</span>
        </Link>
        <nav aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/exchange">Exchange</Link>
          <span className="rl-nav-current">Relayer</span>
        </nav>
      </header>

      <div className="rl-shell">
        <section className="rl-hero">
          <div>
            <span className="rl-badge">Relayer network</span>
            <h1>Run a relayer. Earn on every action.</h1>
            <p>
              Anyone with gas can submit signed orders to the vault and keep the relayer fee the
              user signed. No stake, no approval, no custody of user funds.
            </p>
          </div>
          <div className="rl-notice">
            <span className="rl-dot" aria-hidden="true" />
            <div>
              <strong>Relaying is not live yet</strong>
              <span>The vault is not deployed and the order feed is not running. Your setup is saved for launch.</span>
            </div>
          </div>
        </section>

        <section className="rl-stats" aria-label="Summary">
          <div className="rl-stat">
            <span>Chains serving</span>
            <strong>{servedChains.length}<small> / {activeEvmChains.length}</small></strong>
          </div>
          <div className="rl-stat">
            <span>Funded chains</span>
            <strong>{address ? funded : '–'}<small> ready</small></strong>
          </div>
          <div className="rl-stat">
            <span>Reward per action</span>
            <strong>0.1%<small> default</small></strong>
          </div>
          <div className="rl-stat">
            <span>Fee cap</span>
            <strong>1%<small> of the order</small></strong>
          </div>
        </section>

        <div className="rl-grid">
          <aside className="rl-side">
            <section className="rl-card" aria-labelledby="wallet-title">
              <h2 id="wallet-title">Relayer wallet</h2>
              {!address ? (
                <>
                  <p className="rl-note">
                    A dedicated hot wallet created in this browser. The key never leaves your
                    device. Keep only gas money in it.
                  </p>
                  <button type="button" className="rl-btn primary block" onClick={onCreate}>
                    Create relayer wallet
                  </button>
                </>
              ) : (
                <>
                  <div className="rl-address">
                    <code>{address}</code>
                    <button type="button" className="rl-btn" onClick={copyAddress}>
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="rl-note">
                    Send native gas to this address on each chain you want to serve. Earned fees
                    are paid to it in the same transaction.
                  </p>
                  <div className="rl-actions">
                    <button type="button" className="rl-btn" onClick={() => setShowKey((v) => !v)}>
                      {showKey ? 'Hide key' : 'Back up key'}
                    </button>
                    <button type="button" className="rl-btn danger" onClick={onDelete}>
                      Delete
                    </button>
                  </div>
                  {showKey && key ? (
                    <div className="rl-key" role="alert">
                      <code>{key}</code>
                      <p>Anyone with this key controls the wallet. Browser storage can be cleared at any time, so back it up.</p>
                    </div>
                  ) : null}
                </>
              )}
            </section>

            <section className="rl-card" aria-labelledby="how-title">
              <h2 id="how-title">How relaying works</h2>
              <ol className="rl-steps">
                <li>
                  <span>1</span>
                  <div>
                    <b>Pick chains</b>
                    <p>Switch on chains where the wallet holds enough gas for at least five actions.</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <b>Pick up signed orders</b>
                    <p>Orders carry an ML-DSA signature and a fee the user already approved.</p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <b>Simulate, submit, earn</b>
                    <p>The relayer only sends orders that pay more than their gas, and keeps the fee.</p>
                  </div>
                </li>
              </ol>
            </section>
          </aside>

          <section className="rl-main" aria-labelledby="chains-title">
            <div className="rl-main-head">
              <div>
                <h2 id="chains-title">Chains</h2>
                <p className="rl-note">Gas requirement follows the live gas price.</p>
              </div>
              <button type="button" className="rl-btn" onClick={() => void refresh()} disabled={!address}>
                Refresh balances
              </button>
            </div>

            <ul className="rl-chains">
              {activeEvmChains.map((chain) => {
                const r = readings[chain.id] ?? emptyReading;
                const status = statuses[chain.id];
                const isOn = selected.includes(chain.id);
                const canToggle = Boolean(address) && (status === 'ok' || isOn);
                const missing =
                  r.balance !== null && r.required !== null && r.balance < r.required
                    ? r.required - r.balance
                    : null;
                const pct = fillPercent(r.balance, r.required);
                return (
                  <li key={chain.id} className={`rl-chain ${status} ${isOn ? 'on' : ''}`}>
                    <div className="rl-chain-top">
                      <span className="rl-avatar" style={{ ['--hue' as string]: chainHue(chain.id) }} aria-hidden="true">
                        {chain.name.slice(0, 1)}
                      </span>
                      <div className="rl-chain-title">
                        <b>{chain.name}</b>
                        <span>{chain.nativeSymbol} gas</span>
                      </div>
                      <label className="rl-switch" aria-label={`Serve ${chain.name}`}>
                        <input type="checkbox" checked={isOn} disabled={!canToggle} onChange={() => toggle(chain.id)} />
                        <span />
                      </label>
                    </div>

                    {!address ? (
                      <p className="rl-chain-msg">Create a wallet to see balances.</p>
                    ) : r.loading ? (
                      <p className="rl-chain-msg">Checking balance…</p>
                    ) : r.error ? (
                      <p className="rl-chain-msg warn">{r.error}</p>
                    ) : (
                      <>
                        <div className="rl-balance">
                          <strong>{shortAmount(r.balance ?? 0n)}</strong>
                          <span>of {shortAmount(r.required ?? 0n)} {chain.nativeSymbol} needed</span>
                        </div>
                        <div className="rl-meter" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                          <i style={{ width: `${pct}%` }} />
                        </div>
                      </>
                    )}

                    <div className="rl-chain-foot">
                      {status === 'ok' ? (
                        <span className={`rl-pill ${isOn ? 'on' : 'ready'}`}>{isOn ? 'Serving' : 'Ready to serve'}</span>
                      ) : status === 'low' && missing !== null ? (
                        <span className="rl-pill low">{isOn ? 'Paused · ' : ''}add {shortAmount(missing)} {chain.nativeSymbol}</span>
                      ) : (
                        <span className="rl-pill idle">Not funded</span>
                      )}
                    </div>
                  </li>
                );
              })}
              <li className="rl-chain soon">
                <span className="rl-avatar plus" aria-hidden="true">+</span>
                <b>More chains</b>
                <span className="rl-pill idle">Coming soon</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
