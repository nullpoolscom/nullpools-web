import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPublicClient, formatEther, http, isAddress, type Address } from 'viem';
import { Link } from 'wouter';
import { activeEvmChains, type EvmChainInfo } from '../lib/evmChains';
import { activeSelection, gasStatus, requiredGasBalance, type GasStatus } from '../lib/relayerGas';
import { RELAYER_RUN_COMMANDS, buildRelayerEnv } from '../lib/relayerConfig';
import {
  loadRelayerAddress,
  loadSelectedChains,
  purgeLegacyKey,
  saveRelayerAddress,
  saveSelectedChains,
} from '../lib/relayerStore';
import './relayer.css';

interface ChainReading {
  balance: bigint | null;
  required: bigint | null;
  txCount: number | null;
  error: string | null;
  loading: boolean;
}

const emptyReading: ChainReading = { balance: null, required: null, txCount: null, error: null, loading: false };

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

// Public RPCs are called straight from the browser; the Robinhood endpoint goes through our proxy (CORS).
async function readChain(chain: EvmChainInfo, address: Address): Promise<ChainReading> {
  if (!chain.rpcUrl) return { ...emptyReading, error: 'No public RPC configured yet' };
  try {
    const client = createPublicClient({ transport: http(chain.rpcUrl, { timeout: 12_000 }) });
    const [balance, gasPrice, txCount] = await Promise.all([
      client.getBalance({ address }),
      client.getGasPrice(),
      client.getTransactionCount({ address }),
    ]);
    return { balance, required: requiredGasBalance(gasPrice, chain.l2), txCount, error: null, loading: false };
  } catch {
    return { ...emptyReading, error: 'RPC unreachable. Try again.' };
  }
}

export default function RelayerPage() {
  const [address, setAddress] = useState<Address | null>(() => loadRelayerAddress());
  const [draft, setDraft] = useState<string>(() => loadRelayerAddress() ?? '');
  const [selected, setSelected] = useState<string[]>(() => loadSelectedChains());
  const [readings, setReadings] = useState<Record<string, ChainReading>>({});
  const [copied, setCopied] = useState<'env' | 'run' | null>(null);

  useEffect(() => purgeLegacyKey(), []);

  const draftValid = isAddress(draft.trim(), { strict: false });

  const refresh = useCallback(async () => {
    if (!address) return;
    setReadings(Object.fromEntries(activeEvmChains.map((c) => [c.id, { ...emptyReading, loading: true }])));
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
  const chosen = useMemo(() => activeEvmChains.filter((c) => servedChains.includes(c.id)), [servedChains]);
  const funded = activeEvmChains.filter((c) => statuses[c.id] === 'ok').length;

  function saveAddress() {
    const value = draft.trim();
    if (!isAddress(value, { strict: false })) return;
    setAddress(value as Address);
    saveRelayerAddress(value as Address);
  }

  function clearAddress() {
    setAddress(null);
    setDraft('');
    setSelected([]);
    setReadings({});
    saveRelayerAddress(null);
    saveSelectedChains([]);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id];
      saveSelectedChains(next);
      return next;
    });
  }

  async function copy(text: string, which: 'env' | 'run') {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  const envText = buildRelayerEnv(chosen);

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
              A relayer is a small program that runs around the clock on your own server. It picks up
              signed orders, pays the gas to submit them and keeps the fee the user signed. No stake,
              no approval, no custody of user funds.
            </p>
          </div>
          <div className="rl-notice">
            <span className="rl-dot" aria-hidden="true" />
            <div>
              <strong>Relaying is not live yet</strong>
              <span>The vault is not deployed and the order feed is not running. Set up now; you can start the moment it opens.</span>
            </div>
          </div>
        </section>

        <section className="rl-stats" aria-label="Summary">
          <div className="rl-stat">
            <span>Chains ready to serve</span>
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
              <h2 id="wallet-title">1. Relayer wallet</h2>
              <p className="rl-note">
                Create a fresh wallet for the relayer and paste its <b>public address</b> to check
                gas. This site never asks for the private key: it lives only on your server.
              </p>
              <label className="rl-field">
                <span>Wallet address</span>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="0x…"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={draft.trim() !== '' && !draftValid}
                />
              </label>
              {draft.trim() !== '' && !draftValid ? <p className="rl-error">That is not a valid address.</p> : null}
              <div className="rl-actions">
                <button type="button" className="rl-btn primary" onClick={saveAddress} disabled={!draftValid}>
                  {address ? 'Update address' : 'Check balances'}
                </button>
                {address ? (
                  <button type="button" className="rl-btn danger" onClick={clearAddress}>
                    Remove
                  </button>
                ) : null}
              </div>
            </section>

            <section className="rl-card" aria-labelledby="how-title">
              <h2 id="how-title">How relaying works</h2>
              <ol className="rl-steps">
                <li>
                  <span>1</span>
                  <div>
                    <b>Always on</b>
                    <p>Your relayer polls the order feed every few seconds on every chain you serve.</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <b>Simulate first</b>
                    <p>Each signed order is simulated. It is only sent if the fee beats the gas cost.</p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <b>You pay gas, you keep the fee</b>
                    <p>Users sign orders, never transactions. You send the transaction and receive the fee in it.</p>
                  </div>
                </li>
              </ol>
            </section>
          </aside>

          <div className="rl-stack">
            <section className="rl-main" aria-labelledby="chains-title">
              <div className="rl-main-head">
                <div>
                  <h2 id="chains-title">2. Choose chains</h2>
                  <p className="rl-note">A chain can be switched on once the wallet holds gas for at least five actions.</p>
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
                    r.balance !== null && r.required !== null && r.balance < r.required ? r.required - r.balance : null;
                  const pct = fillPercent(r.balance, r.required);
                  return (
                    <li key={chain.id} className={`rl-chain ${status} ${isOn ? 'on' : ''}`}>
                      <div className="rl-chain-top">
                        <img className="rl-logo" src={chain.logo} alt="" width={40} height={40} />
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
                        <p className="rl-chain-msg">Add the wallet address to see balances.</p>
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
                          <span className={`rl-pill ${isOn ? 'on' : 'ready'}`}>{isOn ? 'Selected' : 'Ready to serve'}</span>
                        ) : status === 'low' && missing !== null ? (
                          <span className="rl-pill low">{isOn ? 'Needs gas · ' : ''}add {shortAmount(missing)} {chain.nativeSymbol}</span>
                        ) : (
                          <span className="rl-pill idle">Not funded</span>
                        )}
                        {r.txCount !== null ? <span className="rl-sent">{r.txCount} tx sent</span> : null}
                      </div>
                    </li>
                  );
                })}
                <li className="rl-chain soon">
                  <span className="rl-plus" aria-hidden="true">+</span>
                  <b>More chains</b>
                  <span className="rl-pill idle">Coming soon</span>
                </li>
              </ul>
            </section>

            <section className="rl-main" aria-labelledby="run-title">
              <h2 id="run-title">3. Start your relayer</h2>
              {chosen.length === 0 ? (
                <p className="rl-note">Select at least one funded chain to generate the configuration for your server.</p>
              ) : (
                <>
                  <p className="rl-note">
                    Save this as <code>.env</code> on your server, add the wallet's key there, then start the
                    process. It keeps running and relays orders on {chosen.map((c) => c.name).join(', ')}.
                  </p>
                  <div className="rl-code">
                    <div className="rl-code-head">
                      <span>.env</span>
                      <button type="button" className="rl-btn" onClick={() => void copy(envText, 'env')}>
                        {copied === 'env' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre>{envText}</pre>
                  </div>
                  <div className="rl-code">
                    <div className="rl-code-head">
                      <span>Run</span>
                      <button type="button" className="rl-btn" onClick={() => void copy(RELAYER_RUN_COMMANDS, 'run')}>
                        {copied === 'run' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre>{RELAYER_RUN_COMMANDS}</pre>
                  </div>
                  <p className="rl-note rl-foot">
                    Keep the wallet funded. If gas runs out on a chain, the relayer skips it until you top up.
                  </p>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
