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

  return (
    <main className="relayer">
      <header className="relayer-top">
        <Link href="/" className="relayer-brand">
          <img src="/nullpools-logo.png" alt="" width={28} height={28} />
          <span>Nullpools</span>
        </Link>
        <Link href="/exchange" className="relayer-link">
          Exchange
        </Link>
      </header>

      <section className="relayer-hero">
        <h1>Become a relayer</h1>
        <p>
          Submit signed orders for anyone and earn the relayer fee on every action you execute.
          Pick the chains you want to serve. You need gas on each one.
        </p>
      </section>

      <section className="relayer-card" aria-labelledby="wallet-title">
        <h2 id="wallet-title">Relayer wallet</h2>
        {!address ? (
          <>
            <p className="relayer-note">
              Create a dedicated hot wallet in this browser. The key never leaves your device.
              Keep only gas money in it.
            </p>
            <button type="button" className="relayer-btn primary" onClick={onCreate}>
              Create relayer wallet
            </button>
          </>
        ) : (
          <>
            <div className="relayer-address">
              <code>{address}</code>
              <button type="button" className="relayer-btn" onClick={copyAddress}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="relayer-note">
              Send native gas to this address on every chain you want to serve. Fees you earn are
              paid straight to it in the same transaction.
            </p>
            <div className="relayer-row">
              <button type="button" className="relayer-btn" onClick={() => setShowKey((v) => !v)}>
                {showKey ? 'Hide private key' : 'Back up private key'}
              </button>
              <button type="button" className="relayer-btn danger" onClick={onDelete}>
                Delete from this browser
              </button>
            </div>
            {showKey && key ? (
              <div className="relayer-key" role="alert">
                <code>{key}</code>
                <p>
                  Anyone with this key controls the wallet. Never share it. This browser storage can
                  be cleared at any time, so back it up.
                </p>
              </div>
            ) : null}
          </>
        )}
      </section>

      <section className="relayer-card" aria-labelledby="chains-title">
        <div className="relayer-card-head">
          <h2 id="chains-title">Chains</h2>
          <button type="button" className="relayer-btn" onClick={() => void refresh()} disabled={!address}>
            Refresh balances
          </button>
        </div>
        <p className="relayer-note">
          A chain can only be switched on when the relayer wallet holds enough gas for at least
          five actions. The amount follows the live gas price.
        </p>

        <ul className="relayer-chains">
          {activeEvmChains.map((chain) => {
            const r = readings[chain.id] ?? emptyReading;
            const status = statuses[chain.id];
            const isOn = selected.includes(chain.id);
            const canToggle = Boolean(address) && (status === 'ok' || isOn);
            const missing =
              r.balance !== null && r.required !== null && r.balance < r.required
                ? r.required - r.balance
                : null;
            return (
              <li key={chain.id} className={`relayer-chain ${status}`}>
                <label className="relayer-check">
                  <input
                    type="checkbox"
                    checked={isOn}
                    disabled={!canToggle}
                    onChange={() => toggle(chain.id)}
                  />
                  <span className="relayer-chain-name">{chain.name}</span>
                </label>
                <div className="relayer-chain-data">
                  {!address ? (
                    <span className="relayer-muted">Create a wallet first</span>
                  ) : r.loading ? (
                    <span className="relayer-muted">Checking…</span>
                  ) : r.error ? (
                    <span className="relayer-warn">{r.error}</span>
                  ) : (
                    <>
                      <span>
                        {shortAmount(r.balance ?? 0n)} {chain.nativeSymbol}
                      </span>
                      <span className="relayer-muted">
                        needs {shortAmount(r.required ?? 0n)} {chain.nativeSymbol}
                      </span>
                    </>
                  )}
                </div>
                <div className="relayer-chain-state">
                  {status === 'ok' ? (
                    <span className={`relayer-pill ${isOn ? 'on' : 'ready'}`}>
                      {isOn ? 'Serving' : 'Ready'}
                    </span>
                  ) : status === 'low' && missing !== null ? (
                    <span className="relayer-pill low">
                      {isOn ? 'Paused, ' : ''}add {shortAmount(missing)} {chain.nativeSymbol}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
          <li className="relayer-chain soon">
            <span className="relayer-chain-name">More chains</span>
            <span className="relayer-pill soon">Coming soon</span>
          </li>
        </ul>
      </section>

      <section className="relayer-card" aria-labelledby="status-title">
        <h2 id="status-title">Status</h2>
        <p className="relayer-stat">
          <strong>{servedChains.length}</strong> chain{servedChains.length === 1 ? '' : 's'} selected and funded
        </p>
        <p className="relayer-note">
          Relaying is not live yet. The vault is not deployed on any chain and the order feed is
          not running. Your wallet and chain choices are saved here and will be used when relaying
          starts.
        </p>
      </section>
    </main>
  );
}
