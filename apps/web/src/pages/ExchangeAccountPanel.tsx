import { useEffect, useState } from 'react';
import { useAppKit } from '@reown/appkit/react';
import { Check, Copy, ExternalLink, WalletCards } from 'lucide-react';
import { createWalletClient, custom, type Address, type EIP1193Provider, type Hex } from 'viem';
import {
  protocolAddresses,
  publicClient,
  robinhoodChain,
  routerAbi,
} from '../lib/nullpoolsProtocol';
import {
  loadStrk20Recipient,
} from '../lib/strk20Wallet';

type WalletAccountSnapshot = {
  address?: Address;
  chainId?: number;
  provider?: EIP1193Provider;
  isConnected: boolean;
  switchToRobinhood?: () => Promise<void>;
};

type PrivacyAccountAuthorization = {
  accountStatus: 'creating' | 'initializing' | 'ready' | 'recovery_required';
  starknetAddress: `0x${string}`;
  deploymentStatus: 'not_deployed' | 'pending' | 'deployed' | 'failed';
  viewingKeyStatus: 'unregistered' | 'registered' | 'failed';
};

type AuthorizationError = Error & { status?: number; code?: number };
type RecipientMappingStatus = 'checking' | 'registered' | 'unregistered' | 'mismatch' | 'not-configured' | 'unavailable';

function shortenAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-5)}`;
}

function encodeStarknetRecipient(address: string): Hex {
  const value = BigInt(address);
  if (value <= 0n || value >= (1n << 251n)) {
    throw new Error('The mapped Starknet address is invalid.');
  }
  return `0x${value.toString(16).padStart(64, '0')}` as Hex;
}

export default function ExchangeAccountPanel({
  wallet,
  onAuthenticate,
  onSessionChange,
}: {
  wallet: WalletAccountSnapshot;
  onAuthenticate: () => Promise<PrivacyAccountAuthorization>;
  onSessionChange?: () => void;
}) {
  const { open } = useAppKit();
  const [copyState, setCopyState] = useState<'wallet' | 'privacy' | null>(null);
  const [privacyAccount, setPrivacyAccount] = useState<PrivacyAccountAuthorization | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [sessionChecking, setSessionChecking] = useState(false);
  const [privacyMessage, setPrivacyMessage] = useState('');
  const [recipientMappingStatus, setRecipientMappingStatus] =
    useState<RecipientMappingStatus>('not-configured');
  const [strk20Recipient, setStrk20Recipient] = useState<string | null>(() => loadStrk20Recipient());
  const [mappingBusy, setMappingBusy] = useState(false);
  const isRobinhoodChain = wallet.chainId === 4663;

  const accountIsReady = privacyAccount?.accountStatus === 'ready'
    && privacyAccount.deploymentStatus === 'deployed'
    && privacyAccount.viewingKeyStatus === 'registered';
  const privacyStatus = privacyAccount
    ? privacyAccount.accountStatus === 'recovery_required'
      ? 'Recovery Required'
      : accountIsReady
        ? 'Ready'
        : privacyAccount.accountStatus === 'creating'
          ? 'Creating'
          : 'Initializing'
    : 'Login required';

  useEffect(() => {
    let active = true;
    setPrivacyAccount(null);
    setPrivacyMessage('');
    setRecipientMappingStatus(protocolAddresses.router ? 'checking' : 'not-configured');
    const savedRecipient = loadStrk20Recipient();
    if (savedRecipient !== strk20Recipient) setStrk20Recipient(savedRecipient);
    if (!wallet.address || !wallet.isConnected || wallet.chainId !== 4663) {
      setSessionChecking(false);
      setRecipientMappingStatus(protocolAddresses.router ? 'unavailable' : 'not-configured');
      return () => { active = false; };
    }

    setSessionChecking(true);
    const query = new URLSearchParams({ evmAddress: wallet.address });
    void fetch(`/api/privacy-accounts/me?${query.toString()}`, { credentials: 'same-origin' })
      .then(async (response) => {
        if (!response.ok) return null;
        return await response.json() as PrivacyAccountAuthorization;
      })
      .then((account) => {
        if (!active) return;
        if (account) setPrivacyAccount(account);
      })
      .catch(() => {
        if (active) setPrivacyAccount(null);
      })
      .finally(() => {
        if (active) setSessionChecking(false);
      });

    if (protocolAddresses.router) {
      void publicClient.readContract({
        address: protocolAddresses.router,
        abi: routerAbi,
        functionName: 'starknetRecipientForWallet',
        args: [wallet.address],
      }).then((registeredRecipient) => {
        if (!active) return;
        if (BigInt(registeredRecipient) === 0n) {
          setRecipientMappingStatus('unregistered');
        } else if (
          !strk20Recipient
          || BigInt(registeredRecipient) !== BigInt(encodeStarknetRecipient(strk20Recipient))
        ) {
          setRecipientMappingStatus('mismatch');
        } else {
          setRecipientMappingStatus('registered');
        }
      }).catch(() => {
        if (active) setRecipientMappingStatus('unavailable');
      });
    }

    return () => { active = false; };
  }, [wallet.address, wallet.chainId, wallet.isConnected, strk20Recipient]);

  useEffect(() => {
    const refreshRecipient = () => setStrk20Recipient(loadStrk20Recipient());
    window.addEventListener('storage', refreshRecipient);
    window.addEventListener('nullpools:strk20-recipient-change', refreshRecipient);
    return () => {
      window.removeEventListener('storage', refreshRecipient);
      window.removeEventListener('nullpools:strk20-recipient-change', refreshRecipient);
    };
  }, []);

  async function copyAddress(address: string, target: 'wallet' | 'privacy') {
    try {
      await navigator.clipboard.writeText(address);
      setCopyState(target);
      window.setTimeout(() => setCopyState((current) => current === target ? null : current), 1800);
    } catch {
      setCopyState(null);
      setPrivacyMessage('Could not copy the address in this browser.');
    }
  }

  async function authorizePrivacyAccount() {
    setPrivacyBusy(true);
    setPrivacyMessage('');
    try {
      const result = await onAuthenticate();
      setPrivacyAccount(result);
      onSessionChange?.();
      setPrivacyMessage('Wallet authenticated. The Starknet account is not ready until deployment and STRK20 registration are verified.');
    } catch (error) {
      const authorizationError = error as AuthorizationError;
      if (authorizationError.status === 503) {
        setPrivacyMessage('Account creation is unavailable because encryption or verified Starknet account configuration is missing.');
      } else if (authorizationError.code === 4001 || /rejected|denied/i.test(authorizationError.message)) {
        setPrivacyMessage('Wallet authorization was cancelled.');
      } else {
        setPrivacyMessage('Could not authenticate this wallet. Please try again.');
      }
    } finally {
      setPrivacyBusy(false);
    }
  }

  async function registerMappedStarknetRecipient() {
    if (!strk20Recipient || !wallet.address || !wallet.provider || !protocolAddresses.router) {
      setPrivacyMessage('Connect a Starknet Wallet API wallet in Shield first, then register that exact address.');
      return;
    }
    setMappingBusy(true);
    setPrivacyMessage('');
    try {
      const recipient = encodeStarknetRecipient(strk20Recipient);
      const walletClient = createWalletClient({
        account: wallet.address,
        chain: robinhoodChain,
        transport: custom(wallet.provider),
      });
      const transactionHash = await walletClient.writeContract({
        address: protocolAddresses.router,
        abi: routerAbi,
        functionName: 'registerStarknetRecipient',
        args: [recipient],
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash: transactionHash });
      if (receipt.status !== 'success') {
        throw new Error('Recipient registration reverted on Robinhood Chain.');
      }
      const registered = await publicClient.readContract({
        address: protocolAddresses.router,
        abi: routerAbi,
        functionName: 'starknetRecipientForWallet',
        args: [wallet.address],
      });
      if (BigInt(registered) !== BigInt(recipient)) {
        throw new Error('The router did not confirm the mapped Starknet recipient.');
      }
      setRecipientMappingStatus('registered');
      setPrivacyMessage('Public Starknet recipient mapping confirmed on Robinhood Chain.');
    } catch (error) {
      const authorizationError = error as AuthorizationError;
      setRecipientMappingStatus('unavailable');
      setPrivacyMessage(
        authorizationError.code === 4001 || /rejected|denied/i.test(authorizationError.message)
          ? 'Recipient registration was cancelled in the wallet.'
          : authorizationError.message || 'Could not register the mapped Starknet recipient.',
      );
    } finally {
      setMappingBusy(false);
    }
  }

  async function endPrivacySession() {
    try {
      await fetch('/api/privacy-accounts/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
      setPrivacyAccount(null);
      onSessionChange?.();
      setPrivacyMessage('Privacy account session ended.');
    } catch {
      setPrivacyMessage('Could not end the privacy account session.');
    }
  }

  function openWalletManager() {
    void open(wallet.isConnected ? { view: 'Account' } : undefined);
  }

  return (
    <section className="account-panel" aria-labelledby="account-title">
      <header className="account-heading">
        <div>
          <h1 id="account-title">My Account</h1>
          <p>Manage your wallet and privacy account.</p>
        </div>
      </header>

      <section className="account-wallet" aria-label="Robinhood Wallet">
        <div className="account-wallet-icon" aria-hidden="true">
          <WalletCards size={17} strokeWidth={1.6} />
        </div>

        <div className="account-wallet-content">
          <div className="account-wallet-heading">
            <h2>Robinhood Wallet</h2>
            <span className={`account-connected ${wallet.isConnected ? 'is-connected' : ''}`}>
              {wallet.isConnected ? 'Connected' : 'Not connected'}
            </span>
          </div>

          {wallet.isConnected && wallet.address ? (
            <>
              <div className="account-wallet-address">
                <code title={wallet.address}>{shortenAddress(wallet.address)}</code>
                <div className="account-icon-actions">
                  <button
                    type="button"
                    className="account-icon-button"
                    onClick={() => void copyAddress(wallet.address!, 'wallet')}
                    aria-label="Copy wallet address"
                    title="Copy wallet address"
                    data-testid="button-copy-wallet-address"
                  >
                    {copyState === 'wallet'
                      ? <Check size={14} aria-hidden="true" />
                      : <Copy size={14} aria-hidden="true" />}
                  </button>
                  <a
                    className="account-icon-button"
                    href={`https://robinhoodchain.blockscout.com/address/${wallet.address}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="View wallet on explorer"
                    title="View wallet on explorer"
                    data-testid="link-wallet-explorer"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              </div>
              <p className="account-network">
                {isRobinhoodChain ? 'Robinhood Chain' : wallet.chainId ? 'Unsupported network' : 'Network unavailable'}
              </p>
            </>
          ) : (
            <button
              type="button"
              className="account-connect-link"
              onClick={openWalletManager}
              data-testid="button-account-connect"
            >
              Login or Create Account
            </button>
          )}

          {wallet.isConnected && (
            <button
              type="button"
              className="account-manage-button"
              onClick={openWalletManager}
              aria-label="Manage wallet"
              title="Manage wallet"
              data-testid="button-account-wallet"
            >
              <WalletCards size={15} aria-hidden="true" />
              <span className="sr-only">Manage wallet</span>
            </button>
          )}

          {wallet.isConnected && !isRobinhoodChain && wallet.switchToRobinhood && (
            <button
              type="button"
              className="account-switch-network"
              onClick={() => void wallet.switchToRobinhood?.()}
              data-testid="button-account-switch-network"
            >
              Switch to Robinhood Chain
            </button>
          )}

          {copyState === 'wallet' && (
            <span className="sr-only" role="status">Wallet address copied.</span>
          )}
        </div>
      </section>

      <section className="account-privacy" aria-labelledby="privacy-account-title">
        <div className="account-privacy-heading">
          <h2 id="privacy-account-title">STRK20 Privacy Account</h2>
          <span className={`account-privacy-status ${accountIsReady ? 'is-ready' : ''}`} data-testid="status-account-privacy">
            {privacyStatus}
          </span>
        </div>

        {privacyAccount && (
          <div className="account-privacy-address">
            <span>Managed account address · not used by Wallet API credits</span>
            <code title={privacyAccount.starknetAddress}>{shortenAddress(privacyAccount.starknetAddress)}</code>
            <button
              type="button"
              className="account-icon-button"
              onClick={() => void copyAddress(privacyAccount.starknetAddress, 'privacy')}
              aria-label="Copy Starknet address"
              title="Copy Starknet address"
              data-testid="button-copy-starknet-address"
            >
              {copyState === 'privacy'
                ? <Check size={14} aria-hidden="true" />
                : <Copy size={14} aria-hidden="true" />}
            </button>
          </div>
        )}

        {wallet.isConnected && isRobinhoodChain && (
          <>
            <div className="account-auto-shield">
              <span>STRK20 Wallet API recipient</span>
              <strong>{strk20Recipient ? shortenAddress(strk20Recipient) : 'Connect a wallet in Shield'}</strong>
            </div>
            <div className="account-auto-shield">
              <span>Robinhood → Starknet mapping</span>
              <strong>
                {recipientMappingStatus === 'registered'
                  ? 'Confirmed'
                  : recipientMappingStatus === 'unregistered'
                    ? 'Not registered'
                    : recipientMappingStatus === 'mismatch'
                      ? 'Address mismatch'
                      : recipientMappingStatus === 'checking'
                        ? 'Checking'
                        : recipientMappingStatus === 'not-configured'
                          ? 'Router unavailable'
                          : 'Could not verify'}
              </strong>
            </div>
            <p className="account-inline-message">
              This publishes the connected STRK20 wallet address as the Robinhood wallet's Starknet recipient. Confirm the address before approving the EVM transaction.
            </p>
            {recipientMappingStatus !== 'registered' && protocolAddresses.router && strk20Recipient && (
              <button
                type="button"
                className="exchange-button account-primary-action"
                disabled={
                  !wallet.isConnected
                  || !wallet.provider
                  || mappingBusy
                  || recipientMappingStatus === 'checking'
                }
                onClick={() => void registerMappedStarknetRecipient()}
                data-testid="button-register-starknet-recipient"
              >
                {mappingBusy
                  ? 'Registering destination…'
                  : recipientMappingStatus === 'mismatch'
                    ? 'Update public Starknet destination'
                    : 'Register public Starknet destination'}
              </button>
            )}
          </>
        )}

        <div className="account-auto-shield">
          <span>STRK20 private credit</span>
          <strong>{accountIsReady ? 'Wallet approval required' : 'Account session required'}</strong>
        </div>

        {wallet.isConnected && !privacyAccount && (
          <button
            type="button"
            className="exchange-button account-primary-action"
            disabled={!isRobinhoodChain || privacyBusy || sessionChecking}
            onClick={() => void authorizePrivacyAccount()}
            data-testid="button-strk-account-login"
          >
            {sessionChecking
              ? 'Checking account…'
              : privacyBusy
                ? 'Signing in…'
                : 'Login or Create Account'}
          </button>
        )}
        {privacyAccount && (
          <button
            type="button"
            className="account-switch-network"
            onClick={() => void endPrivacySession()}
            data-testid="button-strk-account-logout"
          >
            Log out of privacy account
          </button>
        )}

        {!wallet.isConnected && (
          <p className="account-inline-message" role="status">
            Connect your Robinhood wallet to continue.
          </p>
        )}
        {wallet.isConnected && !isRobinhoodChain && (
          <p className="account-inline-message" role="status">
            Switch to Robinhood Chain to continue.
          </p>
        )}
        {privacyMessage && <p className="account-inline-message" role="status">{privacyMessage}</p>}

        <details className="account-security">
          <summary>Security details</summary>
          <p>
            The Starknet keys are encrypted on the server with a configured key-encryption secret.
            Login only authenticates this wallet; it does not authorize transactions. The account stays
            initializing until onchain deployment and STRK20 registration are verified.
          </p>
        </details>
      </section>
    </section>
  );
}
