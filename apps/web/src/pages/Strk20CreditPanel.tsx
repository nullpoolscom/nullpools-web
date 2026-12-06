import { useEffect, useMemo, useState } from "react";
import {
  type WalletWithStarknetFeatures,
} from "@starknet-io/get-starknet-wallet-standard/features";
import { WalletAccountV6, walletV6 } from "starknet";
import type { Address } from "viem";
import {
  connectStrk20Wallet,
  createStrk20DepositAction,
  getDiscoveredStarknetWallets,
  getConnectedStrk20Wallet,
  normalizeStarknetAddress,
  saveStrk20Recipient,
  subscribeToConnectedStrk20Wallet,
  subscribeToStarknetWallets,
} from "../lib/strk20Wallet";

type Settlement = {
  operationId: string;
  evmAddress: string;
  status: "pending_strk20_credit" | "confirmation_submitted" | "completed";
  recipient: string;
  representation: string;
  amount: string;
  walletTransactionHash: string | null;
  confirmationTransactionHash: string | null;
  creditJobStatus: string | null;
  liveTransactionsEnabled: boolean;
};

type Props = {
  walletAddress?: Address;
  sessionReady: boolean;
};

function shorten(value: string): string {
  return `${value.slice(0, 9)}…${value.slice(-7)}`;
}

function validOperationId(value: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(value.trim());
}

export default function Strk20CreditPanel({ walletAddress, sessionReady }: Props) {
  const [wallets, setWallets] = useState<WalletWithStarknetFeatures[]>(() => getDiscoveredStarknetWallets());
  const [connectedWallet, setConnectedWallet] = useState(() => getConnectedStrk20Wallet());
  const selectedWallet = connectedWallet?.wallet ?? null;
  const account: WalletAccountV6 | null = connectedWallet?.account ?? null;
  const [operationId, setOperationId] = useState("");
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => subscribeToStarknetWallets(setWallets), []);

  useEffect(() => subscribeToConnectedStrk20Wallet(setConnectedWallet), []);

  useEffect(() => {
    if (!settlement || settlement.status === "completed" || !sessionReady) return;
    const timer = window.setInterval(() => {
      void loadSettlement(settlement.operationId, false);
    }, 7_500);
    return () => window.clearInterval(timer);
  }, [settlement, sessionReady, walletAddress]);

  const accountAddress = useMemo(() => {
    if (!account) return null;
    try {
      return normalizeStarknetAddress(account.address);
    } catch {
      return null;
    }
  }, [account]);

  async function connect(wallet: WalletWithStarknetFeatures) {
    setBusy(true);
    setMessage("");
    try {
      const connected = await connectStrk20Wallet(wallet);
      saveStrk20Recipient(connected.address);
      setMessage("STRK20 wallet connected on Starknet Mainnet. The address is saved for explicit Robinhood recipient mapping.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not connect the Starknet privacy wallet.");
    } finally {
      setBusy(false);
    }
  }

  async function loadSettlement(id = operationId, showErrors = true) {
    if (!validOperationId(id)) {
      if (showErrors) setMessage("Enter the 32-byte operation ID of a NullToken settlement.");
      return;
    }
    if (!sessionReady || !walletAddress) {
      if (showErrors) setMessage("Authenticate the Robinhood wallet first, then load its settlement.");
      return;
    }
    setBusy(true);
    if (showErrors) setMessage("");
    try {
      const response = await fetch(
        `/api/privacy-accounts/settlements/${id.trim().toLowerCase()}`,
        { credentials: "same-origin" },
      );
      const result = await response.json() as Settlement | { error?: string };
      if (!response.ok) {
        throw new Error("error" in result ? result.error : "Could not verify the settlement.");
      }
      const verified = result as Settlement;
      if (verified.evmAddress.toLowerCase() !== walletAddress.toLowerCase()) {
        throw new Error("The settlement belongs to a different authenticated Robinhood wallet.");
      }
      setSettlement(verified);
      setBalance(null);
      if (accountAddress && BigInt(accountAddress) !== BigInt(verified.recipient)) {
        setMessage("Connected Starknet account does not match the verified recipient. Change the EVM→Starknet mapping before shielding.");
      } else if (showErrors) {
        setMessage(verified.status === "completed"
          ? "STRK20 private credit is confirmed on Starknet."
          : "Verified NullToken settlement loaded. The wallet still requires your approval to create the STRK20 private note.");
      }
    } catch (error) {
      if (showErrors) {
        setSettlement(null);
        setMessage(error instanceof Error ? error.message : "Could not verify this settlement.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function shieldSettlement() {
    if (!account || !selectedWallet || !settlement || !walletAddress) return;
    if (!settlement.liveTransactionsEnabled) {
      setMessage("Mainnet STRK20 transactions are disabled until the complete lifecycle has been verified.");
      return;
    }
    if (settlement.status !== "pending_strk20_credit") {
      setMessage("This operation is no longer waiting for a private credit.");
      return;
    }
    if (BigInt(account.address) !== BigInt(settlement.recipient)) {
      setMessage("The connected Starknet account does not match the settlement recipient.");
      return;
    }

    setBusy(true);
    setMessage("Review the STRK20 deposit details and approve the proof-backed transaction in your Starknet wallet.");
    try {
      const [activeAddress] = await walletV6.requestAccounts(selectedWallet);
      const walletChainId = await walletV6.requestChainId(selectedWallet);
      const readChainId = await account.provider.getChainId();
      if (
        !activeAddress
        || BigInt(activeAddress) !== BigInt(settlement.recipient)
        || BigInt(walletChainId) !== 0x534e5f4d41494en
        || BigInt(readChainId) !== 0x534e5f4d41494en
      ) {
        throw new Error("The connected wallet account or network changed. Reconnect on Starknet Mainnet and reload the settlement.");
      }

      const action = createStrk20DepositAction(settlement.representation, settlement.amount);
      const result = await account.strk20InvokeTransaction([action]);
      const response = await fetch(
        `/api/privacy-accounts/settlements/${settlement.operationId}/strk20-credit`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            evmAddress: walletAddress,
            transactionHash: result.transaction_hash,
          }),
        },
      );
      const job = await response.json() as { status?: string; error?: string };
      if (!response.ok) throw new Error(job.error ?? "The credit-verification worker could not accept this transaction.");
      setSettlement((current) => current
        ? {
            ...current,
            creditJobStatus: job.status ?? "queued",
            walletTransactionHash: result.transaction_hash,
          }
        : current);
      setMessage(`Wallet transaction submitted. The credit worker will verify accepted-L1 finality and the matching STRK20 Deposit event; status: ${job.status ?? "queued"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "STRK20 wallet action was not completed.");
    } finally {
      setBusy(false);
    }
  }

  async function readPrivateBalance() {
    if (!account || !settlement) return;
    setBusy(true);
    setMessage("Approve the private balance read in your Starknet wallet.");
    try {
      const entries = await account.strk20Balances([
        normalizeStarknetAddress(settlement.representation),
      ]);
      const matching = entries.find(
        (entry) => BigInt(entry.token) === BigInt(settlement.representation),
      );
      setBalance(BigInt(matching?.balance ?? "0x0").toString());
      setMessage("Private balance read returned by the connected STRK20 wallet.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The STRK20 wallet could not read this private balance.");
    } finally {
      setBusy(false);
    }
  }

  const walletMatches = Boolean(
    accountAddress
    && settlement
    && BigInt(accountAddress) === BigInt(settlement.recipient),
  );

  return (
    <section className="privacy-panel" aria-labelledby="strk20-credit-title" data-testid="strk20-credit-panel">
      <div className="section-title">
        <div>
          <h2 id="strk20-credit-title">STRK20 private credit</h2>
          <p>Connect a STRK20 Wallet API wallet, load a verified NullToken settlement, then approve its private-note deposit.</p>
        </div>
      </div>

      <div className="deposit-readiness-list">
        <div className="deposit-readiness-row">
          <div>
            <strong>Starknet privacy wallet</strong>
            <span>{accountAddress ? shorten(accountAddress) : "Not connected"}</span>
          </div>
          <b>{accountAddress ? "SN_MAIN" : "NEEDS WALLET"}</b>
        </div>
        <div className="deposit-readiness-row">
          <div>
            <strong>STRK20 authorization</strong>
            <span>Wallet approval is required. The wallet creates the proof and submits the transaction; this app does not access viewing keys or note data.</span>
          </div>
          <b>USER APPROVAL</b>
        </div>
      </div>

      {!account && (
        <div className="deposit-readiness-actions" aria-label="Available Starknet privacy wallets">
          {wallets.length ? wallets.map((wallet, index) => (
            <button
              key={`${wallet.name}-${index}`}
              type="button"
              className="exchange-button exchange-button-muted"
              disabled={busy}
              onClick={() => void connect(wallet)}
            >
              Connect {wallet.name}
            </button>
          )) : (
            <p className="form-hint">No Starknet Wallet API wallet was detected. Install and connect a supported STRK20 privacy wallet.</p>
          )}
        </div>
      )}

      <div className="form-field">
        <label htmlFor="strk20-operation-id">Nullpools operation ID</label>
        <input
          id="strk20-operation-id"
          value={operationId}
          onChange={(event) => setOperationId(event.target.value)}
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
          data-testid="input-strk20-operation-id"
        />
        <p className="form-hint">The API reads amount, NullToken, recipient, and status from the Starknet OApp. No token or amount is entered here.</p>
      </div>

      <div className="deposit-readiness-actions">
        <button
          type="button"
          className="exchange-button exchange-button-muted"
          onClick={() => void loadSettlement()}
          disabled={busy || !sessionReady || !walletAddress}
          data-testid="button-load-strk20-settlement"
        >
          {busy ? "Checking…" : "Load verified settlement"}
        </button>
        <button
          type="button"
          className="exchange-button"
          onClick={() => void shieldSettlement()}
          disabled={busy || !account || !settlement || !walletMatches || settlement.status !== "pending_strk20_credit" || !settlement.liveTransactionsEnabled}
          data-testid="button-strk20-private-credit"
        >
          {settlement?.liveTransactionsEnabled ? "Approve STRK20 private credit" : "Mainnet credit disabled"}
        </button>
      </div>

      {settlement && (
        <div className="deposit-readiness-list" aria-live="polite">
          <div className="deposit-readiness-row">
            <div><strong>Settlement</strong><span>{settlement.status.replaceAll("_", " ")}</span></div>
            <b>{settlement.status === "completed" ? "COMPLETE" : "PENDING"}</b>
          </div>
          {settlement.creditJobStatus && (
            <div className="deposit-readiness-row">
              <div><strong>Credit verification</strong><span>{settlement.creditJobStatus.replaceAll("_", " ")}</span></div>
              <b>{settlement.creditJobStatus === "completed" ? "CONFIRMED" : "IN PROGRESS"}</b>
            </div>
          )}
          <div className="deposit-readiness-row">
            <div><strong>NullToken</strong><span>{shorten(settlement.representation)}</span></div>
            <b>{settlement.amount} units</b>
          </div>
          <div className="deposit-readiness-row">
            <div><strong>Mapped STRK20 recipient</strong><span>{shorten(settlement.recipient)}</span></div>
            <b>{walletMatches ? "MATCHED" : "MISMATCH"}</b>
          </div>
          {settlement.status === "completed" && (
            <button
              type="button"
              className="exchange-button exchange-button-muted"
              onClick={() => void readPrivateBalance()}
              disabled={busy || !account || !walletMatches}
              data-testid="button-read-strk20-private-balance"
            >
              Read private balance in wallet
            </button>
          )}
          {balance !== null && (
            <p className="form-hint" data-testid="strk20-private-balance">
              STRK20 private balance: {balance} smallest units
            </p>
          )}
        </div>
      )}

      {message && <p className="form-hint" role="status">{message}</p>}
    </section>
  );
}
