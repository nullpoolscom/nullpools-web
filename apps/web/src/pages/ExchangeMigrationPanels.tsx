import type { Address } from 'viem';
import ExchangeHistoryPanel from './ExchangeHistoryPanel';
import Strk20CreditPanel from './Strk20CreditPanel';

type ActiveTab = 'shielded-notes' | 'unshield' | 'hidden';
type PageView = 'main' | 'history';
type PrivacyAccountStatus = 'unchecked' | 'checking' | 'missing' | 'initializing' | 'ready' | 'unavailable';

export default function ExchangeMigrationPanels({
  activeTab,
  shieldView,
  unshieldView,
  onShieldViewChange,
  onUnshieldViewChange,
  walletAddress,
  walletReady,
  privacyAccountStatus,
  onOpenAccount,
}: {
  activeTab: ActiveTab;
  shieldView: PageView;
  unshieldView: PageView;
  onShieldViewChange: (view: PageView) => void;
  onUnshieldViewChange: (view: PageView) => void;
  walletAddress?: Address;
  walletReady: boolean;
  privacyAccountStatus: PrivacyAccountStatus;
  onOpenAccount: () => void;
}) {
  const accountReadiness = !walletReady
    ? { label: 'Connect wallet', detail: 'Connect on Robinhood Chain (4663) before account setup.' }
    : privacyAccountStatus === 'ready'
      ? { label: 'Account ready', detail: 'The linked account is initialized; this does not verify a STRK20 private balance.' }
      : privacyAccountStatus === 'missing'
        ? { label: 'Account not created', detail: 'Create the linked privacy account under My Account before depositing.' }
        : privacyAccountStatus === 'initializing'
          ? { label: 'Setup incomplete', detail: 'Account deployment and viewing-key registration are not both confirmed.' }
          : privacyAccountStatus === 'checking'
            ? { label: 'Checking account', detail: 'Waiting for the account service to confirm its state.' }
            : privacyAccountStatus === 'unavailable'
              ? { label: 'Status unavailable', detail: 'The account service could not verify this account.' }
              : { label: 'Not checked', detail: 'Connect a wallet on Robinhood Chain to check account readiness.' };

  return (
    <>
      <section
        className="privacy-grid privacy-grid-single"
        id="shielded-notes"
        role="tabpanel"
        aria-labelledby="exchange-tab-shielded-notes"
        tabIndex={0}
        hidden={activeTab !== 'shielded-notes'}
      >
        <div className="feature-tabs" role="tablist" aria-label="Shield sections">
          <button type="button" role="tab" aria-selected={shieldView === 'main'} onClick={() => onShieldViewChange('main')}>Shield</button>
          <button type="button" role="tab" aria-selected={shieldView === 'history'} onClick={() => onShieldViewChange('history')}>History</button>
        </div>
        <article className="privacy-panel" hidden={shieldView !== 'main'}>
          <div className="section-title">
            <div>
              <h2>Shield</h2>
              <p>Credit a NullToken only after its Main Vault backing and Starknet settlement are verified.</p>
            </div>
          </div>
          <div className="deposit-readiness-list" aria-label="Deposit and auto-shield readiness">
            <div className="deposit-readiness-row" data-testid="deposit-readiness-account">
              <div><strong>Linked private account</strong><span>{accountReadiness.detail}</span></div>
              <b>{accountReadiness.label}</b>
            </div>
            <div className="deposit-readiness-row" data-testid="deposit-readiness-vault">
              <div><strong>Robinhood Main Vault</strong><span>No verified Main Vault deployment or direct-deposit route is configured.</span></div>
              <b>BLOCKED</b>
            </div>
            <div className="deposit-readiness-row" data-testid="deposit-readiness-cross-chain">
              <div><strong>Starknet settlement</strong><span>No verified LayerZero receiver and backed NullToken settlement path is configured.</span></div>
              <b>BLOCKED</b>
            </div>
            <div className="deposit-readiness-row" data-testid="deposit-readiness-strk20">
              <div><strong>STRK20 Wallet API</strong><span>Wallet approval and its supported proving/screening flow are required. Final credit waits for an accepted-L1 Deposit event.</span></div>
              <b>INTEGRATED</b>
            </div>
          </div>
          <div className="deposit-readiness-actions">
            <button type="button" className="exchange-button exchange-button-muted" onClick={onOpenAccount} data-testid="button-open-account-from-shield">
              {walletAddress ? 'View My Account' : 'Connect or create account'}
            </button>
            <button type="button" className="exchange-button" disabled aria-describedby="deposit-unavailable-reason" data-testid="button-deposit-to-start">
              Deposit to Start · Unavailable
            </button>
          </div>
          <p className="form-hint" id="deposit-unavailable-reason" role="status" data-testid="status-private-notes">
            Main Vault deposits are still disabled. The private-credit panel below only accepts a verified operation ID and uses the exact NullToken, amount, and Starknet recipient read from the OApp.
          </p>
          <Strk20CreditPanel
            walletAddress={walletAddress}
            sessionReady={privacyAccountStatus === 'ready'}
          />
        </article>
        <ExchangeHistoryPanel
          walletAddress={walletAddress}
          scope="shield"
          active={activeTab === 'shielded-notes' && shieldView === 'history'}
        />
      </section>

      <section
        className="privacy-grid privacy-grid-single"
        id="unshield"
        role="tabpanel"
        aria-labelledby="exchange-tab-unshield"
        tabIndex={0}
        hidden={activeTab !== 'unshield'}
      >
        <div className="feature-tabs" role="tablist" aria-label="Unshield sections">
          <button type="button" role="tab" aria-selected={unshieldView === 'main'} onClick={() => onUnshieldViewChange('main')}>Unshield</button>
          <button type="button" role="tab" aria-selected={unshieldView === 'history'} onClick={() => onUnshieldViewChange('history')}>History</button>
        </div>
        <article className="privacy-panel" hidden={unshieldView !== 'main'}>
          <div className="section-title">
            <div><h2>Unshield</h2></div>
          </div>
          <div className="notice notice-warning" role="status" data-testid="status-unshield">
            <p>Unshield is unavailable until a STRK20 proof-backed note spend is connected to the authenticated Starknet-to-Robinhood release path.</p>
            <p>No recipient transfer or transaction is submitted from this screen. The Robinhood vault must verify the remote peer, claim, asset, amount, recipient, and available backing before releasing funds.</p>
          </div>
        </article>
        <ExchangeHistoryPanel
          walletAddress={walletAddress}
          scope="unshield"
          active={activeTab === 'unshield' && unshieldView === 'history'}
        />
      </section>
    </>
  );
}
