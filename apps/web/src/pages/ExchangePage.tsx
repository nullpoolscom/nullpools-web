import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'wouter';
import { walletV6 } from 'starknet';
import { useAppKit, useAppKitAccount, useAppKitNetwork, useAppKitProvider } from '@reown/appkit/react';
import {
  createWalletClient,
  custom,
  encodeAbiParameters,
  formatUnits,
  getAddress,
  isAddress,
  keccak256,
  parseEther,
  parseUnits,
  parseEventLogs,
  type Address,
  type EIP1193Provider,
  type Hex,
} from 'viem';
import './exchange.css';
import { CreatorVaultPanel } from './ExchangeAdditionalPanels';
import ExchangeMigrationPanels from './ExchangeMigrationPanels';
import ExchangeHistoryPanel from './ExchangeHistoryPanel';
import ExchangeAccountPanel from './ExchangeAccountPanel';
import { requestExternalRouteQuote, type ExternalProvider, type ExternalRouteQuote } from '../lib/aggregatorRouting';
import {
  parsePoolSearchInput,
  searchRegisteredPools,
  type PoolDiscoveryRecord,
} from '../lib/poolDiscovery';
import {
  getConnectedStrk20Wallet,
  getStrk20PrivateTokenBalance,
  hasSufficientStrk20PrivateBalance,
  normalizeStarknetAddress,
  subscribeToConnectedStrk20Wallet,
  STRK20_MAINNET_CHAIN_ID,
  type ConnectedStrk20Wallet,
} from '../lib/strk20Wallet';
import {
  contractsConfigured,
  calculateFullRangeLiquidity,
  crossChainSettlementBlocker,
  crossChainSettlementEnabled,
  erc20WriteAbi,
  factoryAbi,
  calculatePriceImpactBps,
  findBestDirectQuote,
  permit2Abi,
  PERMIT2_ADDRESS,
  POSITION_MANAGER_ADDRESS,
  positionManagerAbi,
  protocolAddresses,
  publicClient,
  registryAbi,
  robinhoodAppKitNetwork,
  robinhoodChain,
  NATIVE_CURRENCY_ADDRESS,
  ROBINHOOD_CHAIN_ID,
  routerAbi,
  sqrtPriceX96FromAmounts,
  STATE_VIEW_ADDRESS,
  stateViewAbi,
  type MarketQuote,
  type MarketRecord,
  type PoolKey,
} from '../lib/nullpoolsProtocol';

const projectId = import.meta.env.VITE_REOWN_PROJECT_ID;
const erc20Abi = [
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
] as const;

type TokenInfo = { address: `0x${string}`; name: string; symbol: string; decimals: number };
type TokenState = { status: 'empty' | 'invalid' | 'loading' | 'unverified' | 'verified'; info?: TokenInfo; message?: string };
type Quote = Omit<MarketQuote, 'gasEstimate'> & {
  gasEstimate?: bigint;
  priceImpactBps?: bigint | null;
  provider: 'Nullpools Pools' | ExternalProvider;
  external?: ExternalRouteQuote;
  routeNotice?: string;
  inputKey: string;
  expiresAt: number;
};
type WalletClient = ReturnType<typeof createWalletClient>;
type WalletSnapshot = {
  address?: Address;
  chainId?: number;
  client?: WalletClient;
  provider?: EIP1193Provider;
  switchToRobinhood?: () => Promise<void>;
  isConnected: boolean;
};
type PrivacyAccountAuthorization = {
  accountStatus: 'creating' | 'initializing' | 'ready' | 'recovery_required';
  starknetAddress: `0x${string}`;
  deploymentStatus: 'not_deployed' | 'pending' | 'deployed' | 'failed';
  viewingKeyStatus: 'unregistered' | 'registered' | 'failed';
};
type PrivacyAccountGateStatus = 'unchecked' | 'checking' | 'missing' | 'initializing' | 'ready' | 'unavailable';
type TradeGateState = 'connect-wallet' | 'switch-network' | 'private-balance-unavailable' | 'private-swap-unavailable';
type PrivateInputBalanceCheck = {
  key: string;
  available: bigint;
  required: bigint;
  sufficient: boolean;
};
type CreatedPool = {
  poolId: `0x${string}`;
  creator: Address;
  tokenA: Address;
  tokenB: Address;
  sqrtPriceX96: bigint;
  liquidity: bigint;
  active: boolean;
};
type RecoverablePool = {
  pool: CreatedPool;
  market: MarketRecord;
};
type PoolAssetRegistrationStatus = 'not_started' | 'pending' | 'submitted' | 'confirmed' | 'failed' | 'recovery_required' | 'unavailable';
type PoolAssetRegistration = {
  assetId: string;
  sourceChainId: number;
  sourceToken: string;
  name: string;
  symbol: string;
  decimals: number;
  status: PoolAssetRegistrationStatus;
  representationAddress: string | null;
  transactionHash: string | null;
  message: string;
};
type PoolAssetRegistrations = {
  poolId: string;
  crossChainReady: boolean;
  assets: PoolAssetRegistration[];
};
type PoolReferenceQuote = { provider: ExternalProvider; amountOut: bigint };

async function requestPoolAssetRegistrations(
  poolId: string,
  authorization?: { transactionHash: string; authorizationTimestamp: number; signature: string },
): Promise<PoolAssetRegistrations> {
  const response = await fetch(`/api/pools/${poolId}/asset-registrations`, {
    method: authorization ? 'POST' : 'GET',
    ...(authorization
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authorization) }
      : {}),
  });
  if (!response.ok) throw new Error('Pool asset registration state is unavailable.');
  return await response.json() as PoolAssetRegistrations;
}
type ExchangeTab = 'trade' | 'create-pool' | 'shielded-notes' | 'unshield' | 'my-account';
type PageView = 'main' | 'history';
type MyPoolsView = 'pools' | 'activity' | 'creator-vault';

const exchangeTabs: { value: ExchangeTab; label: string; testId: string }[] = [
  { value: 'trade', label: 'Trade', testId: 'link-trade' },
  { value: 'create-pool', label: 'Create Aggregator', testId: 'link-create-aggregator' },
  { value: 'shielded-notes', label: 'Shadow', testId: 'link-shield' },
  { value: 'unshield', label: 'Unshadow', testId: 'link-unshield' },
  { value: 'my-account', label: 'My Account', testId: 'link-my-account' },
];

function tabFromHash(hash: string): ExchangeTab {
  if (hash === 'my-pools' || hash === 'pool-history' || hash === 'creator-vault') return 'create-pool';
  if (hash === 'shield' || hash === 'shield-history' || hash === 'shielded-notes') return 'shielded-notes';
  if (hash === 'unshield-history') return 'unshield';
  if (hash === 'history' || hash === 'trade-history') return 'trade';
  return exchangeTabs.find((tab) => tab.value === hash)?.value ?? 'trade';
}

function normalizeAddress(value: string): `0x${string}` | undefined {
  if (value.trim().toLowerCase() === 'eth') return NATIVE_CURRENCY_ADDRESS;
  if (!isAddress(value, { strict: false })) return undefined;
  try {
    return getAddress(value);
  } catch {
    return undefined;
  }
}

function safeParseUnits(value: string, decimals: number): bigint | undefined {
  if (!value.trim()) return undefined;
  try {
    return parseUnits(value.trim(), decimals);
  } catch {
    return undefined;
  }
}

function formatImpactBps(impactBps: bigint | null | undefined): string {
  if (impactBps === null || impactBps === undefined) return 'Unavailable';
  const sign = impactBps < 0n ? '−' : '';
  const absolute = impactBps < 0n ? -impactBps : impactBps;
  return `${sign}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}%`;
}

function WalletConnectButton({ onWalletChange }: { onWalletChange: (wallet: WalletSnapshot) => void }) {
  const { open } = useAppKit();
  const account = useAppKitAccount({ namespace: 'eip155' });
  const network = useAppKitNetwork();
  const { walletProvider } = useAppKitProvider<EIP1193Provider>('eip155');
  const address = account.address && isAddress(account.address) ? getAddress(account.address) : undefined;
  const chainId = typeof network.chainId === 'string' ? Number(network.chainId) : network.chainId;
  const switchToRobinhood = useCallback(async () => {
    await network.switchNetwork(robinhoodAppKitNetwork);
  }, [network.switchNetwork]);
  const client = useMemo(() => {
    if (!account.isConnected || !address || !walletProvider) return undefined;
    return createWalletClient({
      account: address,
      chain: robinhoodChain,
      transport: custom(walletProvider),
    });
  }, [account.isConnected, address, walletProvider]);

  useEffect(() => {
    onWalletChange({
      address,
      chainId,
      client,
      provider: walletProvider,
      switchToRobinhood,
      isConnected: account.isConnected,
    });
  }, [account.isConnected, address, chainId, client, walletProvider, switchToRobinhood, onWalletChange]);

  return (
    <button
      type="button"
      className="exchange-button exchange-button-muted wallet-connect-button"
      onClick={() => void open()}
      data-testid="button-wallet-connect"
    >
      {account.isConnected ? 'Manage wallet' : 'Login or Create Account'}
    </button>
  );
}

function TokenField({
  label, value, onChange, state, testId,
}: {
  label: string; value: string; onChange: (value: string) => void; state: TokenState; testId: string;
}) {
  return (
    <div className="token-field">
      <label htmlFor={testId}>{label} address</label>
      <input
        id={testId}
        type="text"
        inputMode="text"
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
        placeholder="0x…"
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        aria-describedby={`${testId}-state`}
        data-testid={testId}
      />
      <div className={`token-validation is-${state.status}`} id={`${testId}-state`} role="status" data-testid={`${testId}-status`}>
        {state.status === 'verified' && state.info
          ? <><span className="validation-dot" />{state.info.name} · {state.info.symbol} · {state.info.decimals} decimals</>
          : state.status === 'loading' ? 'Checking address and token metadata…'
            : state.status === 'invalid' ? state.message
              : state.status === 'unverified' ? state.message
                : 'Enter a token contract address'}
      </div>
    </div>
  );
}

function BalanceActions({
  balance,
  decimals,
  loading,
  onSet,
  testId,
}: {
  balance?: bigint;
  decimals: number;
  loading: boolean;
  onSet: (value: string) => void;
  testId: string;
}) {
  return (
    <div className="balance-actions">
      <span>{loading ? 'Balance: reading…' : balance === undefined ? 'Balance: —' : `Balance: ${formatUnits(balance, decimals)}`}</span>
      <button type="button" onClick={() => balance !== undefined && onSet(formatUnits(balance / 2n, decimals))} disabled={balance === undefined} data-testid={`${testId}-half`}>50%</button>
      <button type="button" onClick={() => balance !== undefined && onSet(formatUnits(balance, decimals))} disabled={balance === undefined} data-testid={`${testId}-max`}>MAX</button>
    </div>
  );
}

function ExchangePage() {
  const { open: openWalletModal } = useAppKit();
  const initialHash = typeof window === 'undefined' ? '' : window.location.hash.slice(1);
  const [activeTab, setActiveTab] = useState<ExchangeTab>(() => (
    tabFromHash(initialHash)
  ));
  const [tradeView, setTradeView] = useState<PageView>(() => (
    initialHash === 'history' || initialHash === 'trade-history' ? 'history' : 'main'
  ));
  const [createPoolView, setCreatePoolView] = useState<'create' | 'my-pools'>(() => (
    initialHash === 'my-pools' || initialHash === 'pool-history' || initialHash === 'creator-vault' ? 'my-pools' : 'create'
  ));
  const [myPoolsView, setMyPoolsView] = useState<MyPoolsView>(() => (
    initialHash === 'creator-vault' ? 'creator-vault' : initialHash === 'pool-history' ? 'activity' : 'pools'
  ));
  const [shieldView, setShieldView] = useState<PageView>(() => (
    initialHash === 'shield-history' ? 'history' : 'main'
  ));
  const [unshieldView, setUnshieldView] = useState<PageView>(() => (
    initialHash === 'unshield-history' ? 'history' : 'main'
  ));
  const [tokenAAddress, setTokenAAddress] = useState('');
  const [tokenBAddress, setTokenBAddress] = useState('');
  const [tokenA, setTokenA] = useState<TokenState>({ status: 'empty' });
  const [tokenB, setTokenB] = useState<TokenState>({ status: 'empty' });
  const [poolSearchInput, setPoolSearchInput] = useState('');
  const [poolSearchResults, setPoolSearchResults] = useState<PoolDiscoveryRecord[]>([]);
  const [poolSearchStatus, setPoolSearchStatus] = useState<'idle' | 'loading' | 'results' | 'empty' | 'invalid' | 'error'>('idle');
  const [poolSearchMessage, setPoolSearchMessage] = useState('');
  const [selectedTradePoolId, setSelectedTradePoolId] = useState<Hex | null>(null);
  const poolSearchRequest = useRef(0);
  const [tokenABalance, setTokenABalance] = useState<bigint>();
  const [tokenBBalance, setTokenBBalance] = useState<bigint>();
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [availablePoolRoutes, setAvailablePoolRoutes] = useState({ kyberSwap: false, matcha: false });
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle');
  const [quoteMessage, setQuoteMessage] = useState('');
  const [quoteRefreshNonce, setQuoteRefreshNonce] = useState(0);
  const [liquidityA, setLiquidityA] = useState('');
  const [liquidityB, setLiquidityB] = useState('');
  const [poolReferenceQuote, setPoolReferenceQuote] = useState<PoolReferenceQuote | null>(null);
  const [poolReferenceStatus, setPoolReferenceStatus] = useState<'idle' | 'loading' | 'available' | 'unavailable'>('idle');
  const [wallet, setWallet] = useState<WalletSnapshot>({ isConnected: false });
  const [strk20Wallet, setStrk20Wallet] = useState<ConnectedStrk20Wallet | null>(() => getConnectedStrk20Wallet());
  const [inputNullTokenAddress, setInputNullTokenAddress] = useState<string | null>(null);
  const [privateInputBalanceCheck, setPrivateInputBalanceCheck] = useState<PrivateInputBalanceCheck | null>(null);
  const [privateInputBalanceBusy, setPrivateInputBalanceBusy] = useState(false);
  const [privacyAccountGateStatus, setPrivacyAccountGateStatus] = useState<PrivacyAccountGateStatus>('unchecked');
  const [privacyAccountCheckNonce, setPrivacyAccountCheckNonce] = useState(0);
  const [tradeEligibilityChecking, setTradeEligibilityChecking] = useState(false);
  const [txStatus, setTxStatus] = useState<'idle' | 'approving' | 'submitting' | 'confirming' | 'success' | 'error'>('idle');
  const [txMessage, setTxMessage] = useState('');
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [createdPool, setCreatedPool] = useState<CreatedPool | null>(null);
  const [recoverablePools, setRecoverablePools] = useState<RecoverablePool[]>([]);
  const [poolRecoveryLoading, setPoolRecoveryLoading] = useState(false);
  const [poolRecoveryMessage, setPoolRecoveryMessage] = useState('');
  const [poolAssetRegistrations, setPoolAssetRegistrations] = useState<Record<string, PoolAssetRegistrations>>({});
  const [poolRegistrationMessage, setPoolRegistrationMessage] = useState('');
  const [poolCreationTransactionHash, setPoolCreationTransactionHash] = useState<`0x${string}` | null>(null);
  const [poolRegistrationSubmitting, setPoolRegistrationSubmitting] = useState(false);
  const selectedTradePool = useMemo(
    () => poolSearchResults.find((pool) => pool.poolId.toLowerCase() === selectedTradePoolId?.toLowerCase()),
    [poolSearchResults, selectedTradePoolId],
  );
  const normalizedA = useMemo(() => normalizeAddress(tokenAAddress), [tokenAAddress]);
  const normalizedB = useMemo(() => normalizeAddress(tokenBAddress), [tokenBAddress]);
  const quoteInputKey = `${selectedTradePoolId ?? ''}|${normalizedA ?? ''}|${normalizedB ?? ''}|${amount}`;
  const privateBalanceCheckKey = `${selectedTradePoolId ?? ''}|${normalizedA ?? ''}|${inputNullTokenAddress ?? ''}|${amount}|${strk20Wallet?.account.address ?? ''}`;
  const latestQuoteInputKey = useRef(quoteInputKey);
  latestQuoteInputKey.current = quoteInputKey;
  const canQuote = Boolean(protocolAddresses.registry) && Boolean(selectedTradePool?.market.active && selectedTradePool.liquidity > 0n) &&
    tokenA.status === 'verified' && tokenB.status === 'verified' &&
    Boolean(amount) && Number(amount) > 0 && normalizedA !== normalizedB;
  const walletReady = wallet.isConnected && Boolean(wallet.address && wallet.client) && wallet.chainId === ROBINHOOD_CHAIN_ID;
  // Balance is read from the connected STRK20 wallet. The official STRK20 proof-backed
  // callback is implemented; live execution stays off until deployment and the full
  // bidirectional settlement/credit lifecycle are verified.
  const privateSwapExecutionEnabled = false;
  const hasCurrentPrivateInputBalance = privateInputBalanceCheck?.key === privateBalanceCheckKey
    && privateInputBalanceCheck.sufficient;

  useEffect(() => {
    let cancelled = false;
    const routerAddress = protocolAddresses.router;
    if (
      tokenA.status !== 'verified'
      || tokenB.status !== 'verified'
      || !tokenA.info
      || !tokenB.info
      || !routerAddress
      || tokenA.info.address.toLowerCase() === tokenB.info.address.toLowerCase()
    ) {
      setPoolReferenceQuote(null);
      setPoolReferenceStatus('idle');
      return () => { cancelled = true; };
    }

    setPoolReferenceQuote(null);
    setPoolReferenceStatus('loading');
    const providers: ExternalProvider[] = ['KyberSwap', 'Matcha (0x API)'];
    const amountIn = parseUnits('1', tokenA.info.decimals);
    void Promise.allSettled(providers.map(async (provider) => ({
      provider,
      quote: await requestExternalRouteQuote({
        provider,
        tokenIn: tokenA.info!.address,
        tokenOut: tokenB.info!.address,
        amountIn,
        routerAddress,
      }),
    }))).then((results) => {
      if (cancelled) return;
      const quotes = results.flatMap((result) => (
        result.status === 'fulfilled' && result.value.quote
          ? [{ provider: result.value.provider, amountOut: result.value.quote.amountOut }]
          : []
      ));
      const best = quotes.reduce<PoolReferenceQuote | null>(
        (current, candidate) => !current || candidate.amountOut > current.amountOut ? candidate : current,
        null,
      );
      setPoolReferenceQuote(best);
      setPoolReferenceStatus(best ? 'available' : 'unavailable');
    });

    return () => { cancelled = true; };
  }, [
    tokenA.status,
    tokenA.info?.address,
    tokenA.info?.decimals,
    tokenB.status,
    tokenB.info?.address,
    tokenB.info?.decimals,
  ]);

  useEffect(() => subscribeToConnectedStrk20Wallet(setStrk20Wallet), []);

  useEffect(() => {
    let cancelled = false;
    setInputNullTokenAddress(null);
    setPrivateInputBalanceCheck(null);
    if (!selectedTradePool || !normalizedA) return () => { cancelled = true; };
    void requestPoolAssetRegistrations(selectedTradePool.poolId)
      .then((registrations) => {
        if (cancelled) return;
        const registration = registrations.assets.find((asset) =>
          asset.sourceToken.toLowerCase() === normalizedA.toLowerCase()
          && asset.status === 'confirmed'
          && Boolean(asset.representationAddress),
        );
        setInputNullTokenAddress(registration?.representationAddress ?? null);
      })
      .catch(() => {
        if (!cancelled) setInputNullTokenAddress(null);
      });
    return () => { cancelled = true; };
  }, [selectedTradePool?.poolId, normalizedA]);

  useEffect(() => {
    setPrivateInputBalanceCheck(null);
  }, [privateBalanceCheckKey]);

  useEffect(() => {
    let cancelled = false;
    if (!wallet.isConnected || !wallet.address || wallet.chainId !== ROBINHOOD_CHAIN_ID) {
      setPrivacyAccountGateStatus('unchecked');
      return () => { cancelled = true; };
    }

    setPrivacyAccountGateStatus('checking');
    const query = new URLSearchParams({ evmAddress: wallet.address });
    void fetch(`/api/privacy-accounts/me?${query.toString()}`, { credentials: 'same-origin' })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401 || response.status === 404) {
          setPrivacyAccountGateStatus('missing');
          return;
        }
        if (!response.ok) {
          setPrivacyAccountGateStatus('unavailable');
          return;
        }
        const account = await response.json() as PrivacyAccountAuthorization;
        if (cancelled) return;
        const ready = account.accountStatus === 'ready'
          && account.deploymentStatus === 'deployed'
          && account.viewingKeyStatus === 'registered';
        setPrivacyAccountGateStatus(ready ? 'ready' : 'initializing');
      })
      .catch(() => {
        if (!cancelled) setPrivacyAccountGateStatus('unavailable');
      });

    return () => { cancelled = true; };
  }, [wallet.address, wallet.chainId, wallet.isConnected, privacyAccountCheckNonce]);

  const readPoolAssetRegistration = useCallback(async (poolId: `0x${string}`) => {
    try {
      const result = await requestPoolAssetRegistrations(poolId);
      setPoolAssetRegistrations((current) => ({ ...current, [poolId]: result }));
      return result;
    } catch {
      setPoolAssetRegistrations((current) => {
        const next = { ...current };
        delete next[poolId];
        return next;
      });
      setPoolRegistrationMessage('Token representation status could not be verified from Starknet.');
      return null;
    }
  }, []);

  const startPoolAssetRegistration = useCallback(async (
    poolId: `0x${string}`,
    transactionHash: `0x${string}`,
  ) => {
    setPoolRegistrationSubmitting(true);
    setPoolRegistrationMessage('Checking the confirmed pool and registration service before requesting wallet authorization.');
    try {
      if (!wallet.client || !wallet.address) throw new Error('Connect the pool creator wallet before authorizing registration.');
      const current = await requestPoolAssetRegistrations(poolId);
      setPoolAssetRegistrations((existing) => ({ ...existing, [poolId]: current }));
      if (current.crossChainReady) {
        setPoolRegistrationMessage('');
        return current;
      }
      const blocked = current.assets.find((asset) => (
        asset.status === 'unavailable'
        || asset.status === 'recovery_required'
        || asset.status === 'pending'
        || asset.status === 'submitted'
      ));
      if (blocked) {
        setPoolRegistrationMessage(blocked.message);
        return current;
      }
      setPoolRegistrationMessage('Authorize the token registration request in your wallet. This message does not spend funds.');
      const authorizationTimestamp = Math.floor(Date.now() / 1000);
      const message = [
        'Nullpools pool asset registration',
        `Source chain: ${ROBINHOOD_CHAIN_ID}`,
        `Pool ID: ${poolId.toLowerCase()}`,
        `Creation transaction: ${transactionHash.toLowerCase()}`,
        `Issued at: ${authorizationTimestamp}`,
      ].join('\n');
      const signature = await wallet.client.signMessage({ account: wallet.address, message });
      const result = await requestPoolAssetRegistrations(poolId, {
        transactionHash,
        authorizationTimestamp,
        signature,
      });
      setPoolAssetRegistrations((current) => ({ ...current, [poolId]: result }));
      setPoolRegistrationMessage('');
      return result;
    } catch {
      setPoolRegistrationMessage('Pool creation is confirmed, but token registration authorization or verification did not complete. Use retry to continue.');
      return null;
    } finally {
      setPoolRegistrationSubmitting(false);
    }
  }, [wallet.address, wallet.client]);

  const handleWalletChange = useCallback((nextWallet: WalletSnapshot) => {
    setWallet((current) => (
      current.address === nextWallet.address
      && current.chainId === nextWallet.chainId
      && current.isConnected === nextWallet.isConnected
      && current.provider === nextWallet.provider
        ? current
        : nextWallet
    ));
  }, []);

  const authorizePrivacyIdentity = useCallback(async (): Promise<PrivacyAccountAuthorization> => {
    if (!wallet.address || !wallet.provider || !wallet.isConnected) {
      throw new Error('Connect your Robinhood wallet before continuing.');
    }
    if (wallet.chainId !== 4663) {
      throw new Error('Switch to Robinhood Chain before continuing.');
    }

    const challengeResponse = await fetch('/api/privacy-accounts/challenges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evmAddress: wallet.address }),
    });
    const challengeBody = await challengeResponse.json() as { challengeId?: string; typedData?: string; error?: string };
    if (!challengeResponse.ok || !challengeBody.challengeId || !challengeBody.typedData) {
      throw Object.assign(
        new Error(challengeBody.error ?? 'Account authorization could not be started.'),
        { status: challengeResponse.status },
      );
    }

    const typedData = JSON.parse(challengeBody.typedData) as Record<string, unknown>;
    const signed = await wallet.provider.request({
      method: 'eth_signTypedData_v4',
      params: [wallet.address, JSON.stringify(typedData)],
    });
    if (typeof signed !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signed)) {
      throw new Error('The wallet did not return a valid authorization signature.');
    }

    const authorizationResponse = await fetch('/api/privacy-accounts/authorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: challengeBody.challengeId,
        evmAddress: wallet.address,
        signature: signed,
      }),
    });
    const authorizationBody = await authorizationResponse.json() as PrivacyAccountAuthorization & { error?: string };
    if (!authorizationResponse.ok) {
      throw Object.assign(
        new Error(authorizationBody.error ?? 'The privacy account could not be authorized.'),
        { status: authorizationResponse.status },
      );
    }
    return authorizationBody;
  }, [wallet.address, wallet.chainId, wallet.isConnected, wallet.provider]);

  function pushRouteHash(routeHash: string) {
    const nextHash = `#${routeHash}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }

  function selectTab(tab: ExchangeTab) {
    setActiveTab(tab);
    const routeHash = tab === 'trade'
      ? tradeView === 'history' ? 'trade-history' : 'trade'
      : tab === 'create-pool'
        ? createPoolView === 'create' ? 'create-pool' : myPoolsView === 'creator-vault' ? 'creator-vault' : myPoolsView === 'activity' ? 'pool-history' : 'my-pools'
        : tab === 'shielded-notes'
          ? shieldView === 'history' ? 'shield-history' : 'shield'
          : tab === 'unshield'
            ? unshieldView === 'history' ? 'unshield-history' : 'unshield'
            : 'my-account';
    pushRouteHash(routeHash);
  }

  function selectTradeView(view: PageView) {
    setTradeView(view);
    pushRouteHash(view === 'history' ? 'trade-history' : 'trade');
  }

  function selectCreatePoolView(view: 'create' | 'my-pools') {
    setCreatePoolView(view);
    if (view === 'create') pushRouteHash('create-pool');
    else pushRouteHash(myPoolsView === 'creator-vault' ? 'creator-vault' : myPoolsView === 'activity' ? 'pool-history' : 'my-pools');
  }

  function selectMyPoolsView(view: MyPoolsView) {
    setMyPoolsView(view);
    pushRouteHash(view === 'creator-vault' ? 'creator-vault' : view === 'activity' ? 'pool-history' : 'my-pools');
  }

  function selectShieldView(view: PageView) {
    setShieldView(view);
    pushRouteHash(view === 'history' ? 'shield-history' : 'shield');
  }

  function selectUnshieldView(view: PageView) {
    setUnshieldView(view);
    pushRouteHash(view === 'history' ? 'unshield-history' : 'unshield');
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const currentIndex = exchangeTabs.findIndex((tab) => tab.value === event.currentTarget.value);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % exchangeTabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + exchangeTabs.length) % exchangeTabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = exchangeTabs.length - 1;
    else return;

    event.preventDefault();
    const nextTab = exchangeTabs[nextIndex];
    document.getElementById(`exchange-tab-${nextTab.value}`)?.focus();
    selectTab(nextTab.value);
  }

  useEffect(() => {
    const syncTabFromLocation = () => {
      const requestedTab = window.location.hash.slice(1);
      const nextTab = tabFromHash(requestedTab);
      setActiveTab(nextTab);
      if (requestedTab === 'history' || requestedTab === 'trade-history') setTradeView('history');
      else if (requestedTab === 'trade') setTradeView('main');
      if (requestedTab === 'my-pools' || requestedTab === 'creator-vault' || requestedTab === 'pool-history') {
        setCreatePoolView('my-pools');
        setMyPoolsView(requestedTab === 'creator-vault' ? 'creator-vault' : requestedTab === 'pool-history' ? 'activity' : 'pools');
      } else if (requestedTab === 'create-pool') setCreatePoolView('create');
      if (requestedTab === 'shield-history') setShieldView('history');
      else if (requestedTab === 'shield' || requestedTab === 'shielded-notes') setShieldView('main');
      if (requestedTab === 'unshield-history') setUnshieldView('history');
      else if (requestedTab === 'unshield') setUnshieldView('main');
      const knownRoutes = [
        'trade', 'trade-history', 'history', 'create-pool', 'my-pools', 'pool-history', 'creator-vault',
        'shield', 'shielded-notes', 'shield-history', 'unshield', 'unshield-history', 'my-account',
      ];
      if (requestedTab && !knownRoutes.includes(requestedTab)) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#trade`);
      }
    };
    syncTabFromLocation();
    window.addEventListener('popstate', syncTabFromLocation);
    window.addEventListener('hashchange', syncTabFromLocation);
    return () => {
      window.removeEventListener('popstate', syncTabFromLocation);
      window.removeEventListener('hashchange', syncTabFromLocation);
    };
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Exchange | Nullpools';
    return () => { document.title = previousTitle; };
  }, []);

  useEffect(() => {
    setQuote(null);
    setQuoteState('idle');
    setQuoteMessage('');
  }, [quoteInputKey]);

  useEffect(() => {
    const input = poolSearchInput.trim();
    const requestId = ++poolSearchRequest.current;
    if (!input) {
      setPoolSearchResults([]);
      setPoolSearchStatus('idle');
      setPoolSearchMessage('');
      return;
    }

    const parsed = parsePoolSearchInput(input);
    if (!parsed.ok) {
      setPoolSearchResults([]);
      setPoolSearchStatus('invalid');
      setPoolSearchMessage(parsed.message);
      return;
    }

    setPoolSearchResults([]);
    setPoolSearchStatus('loading');
    setPoolSearchMessage('Searching the Robinhood Chain registry…');
    const timer = window.setTimeout(() => {
      void searchRegisteredPools(parsed.value).then((results) => {
        if (requestId !== poolSearchRequest.current) return;
        setPoolSearchResults(results);
        setPoolSearchStatus(results.length > 0 ? 'results' : 'empty');
        setPoolSearchMessage(results.length > 0
          ? `${results.length} registered ${results.length === 1 ? 'pool' : 'pools'} found on Robinhood Chain.`
          : 'No registered pool matches this token, pair, or PoolId.');
      }).catch((error: unknown) => {
        if (requestId !== poolSearchRequest.current) return;
        setPoolSearchStatus('error');
        setPoolSearchMessage(error instanceof Error ? error.message : 'Pool search could not read the onchain registry.');
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [poolSearchInput]);

  useEffect(() => {
    let cancelled = false;
    async function verify(address: `0x${string}` | undefined, setState: (state: TokenState) => void) {
      if (!address) {
        setState({ status: tokenAAddress ? 'invalid' : 'empty', message: 'Enter a valid EVM address.' });
        return;
      }
      setState({ status: 'loading' });
      try {
        if (address === NATIVE_CURRENCY_ADDRESS) {
          if (!cancelled) {
            setState({ status: 'verified', info: { address, name: 'Ether', symbol: 'ETH', decimals: 18 } });
          }
          return;
        }
        const code = await publicClient.getCode({ address });
        if (!code || code === '0x') {
          if (!cancelled) setState({ status: 'unverified', message: 'No contract bytecode found at this address on Robinhood Chain.' });
          return;
        }
        const [name, symbol, decimals] = await Promise.all([
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'name' }),
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'symbol' }),
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'decimals' }),
        ]);
        if (cancelled) return;
        setState({ status: 'verified', info: { address, name, symbol, decimals: Number(decimals) } });
      } catch {
        if (!cancelled) setState({ status: 'unverified', message: 'Token metadata could not be verified on Robinhood Chain. Check the address or RPC availability.' });
      }
    }
    void verify(normalizedA, setTokenA);
    return () => { cancelled = true; };
  }, [normalizedA, tokenAAddress]);

  useEffect(() => {
    let cancelled = false;
    async function verify(address: `0x${string}` | undefined, setState: (state: TokenState) => void) {
      if (!address) {
        setState({ status: tokenBAddress ? 'invalid' : 'empty', message: 'Enter a valid EVM address.' });
        return;
      }
      setState({ status: 'loading' });
      try {
        if (address === NATIVE_CURRENCY_ADDRESS) {
          if (!cancelled) {
            setState({ status: 'verified', info: { address, name: 'Ether', symbol: 'ETH', decimals: 18 } });
          }
          return;
        }
        const code = await publicClient.getCode({ address });
        if (!code || code === '0x') {
          if (!cancelled) setState({ status: 'unverified', message: 'No contract bytecode found at this address on Robinhood Chain.' });
          return;
        }
        const [name, symbol, decimals] = await Promise.all([
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'name' }),
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'symbol' }),
          publicClient.readContract({ address, abi: erc20Abi, functionName: 'decimals' }),
        ]);
        if (cancelled) return;
        setState({ status: 'verified', info: { address, name, symbol, decimals: Number(decimals) } });
      } catch {
        if (!cancelled) setState({ status: 'unverified', message: 'Token metadata could not be verified on Robinhood Chain. Check the address or RPC availability.' });
      }
    }
    void verify(normalizedB, setTokenB);
    return () => { cancelled = true; };
  }, [normalizedB, tokenBAddress]);

  useEffect(() => {
    let cancelled = false;
    if (activeTab !== 'create-pool' || !wallet.address) {
      setTokenABalance(undefined);
      setTokenBBalance(undefined);
      setBalanceLoading(false);
      return () => { cancelled = true; };
    }
    const readBalance = async (info: TokenInfo | undefined): Promise<bigint | undefined> => {
      if (!wallet.address || !info) return undefined;
      if (info.address === NATIVE_CURRENCY_ADDRESS) {
        return publicClient.getBalance({ address: wallet.address });
      }
      return publicClient.readContract({
        address: info.address,
        abi: erc20WriteAbi,
        functionName: 'balanceOf',
        args: [wallet.address],
      });
    };
    setBalanceLoading(Boolean(wallet.address && (tokenA.info || tokenB.info)));
    Promise.all([readBalance(tokenA.info), readBalance(tokenB.info)])
      .then(([balanceA, balanceB]) => {
        if (cancelled) return;
        setTokenABalance(balanceA);
        setTokenBBalance(balanceB);
      })
      .catch(() => {
        if (cancelled) return;
        setTokenABalance(undefined);
        setTokenBBalance(undefined);
      })
      .finally(() => {
        if (!cancelled) setBalanceLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeTab, wallet.address, tokenA.info, tokenB.info]);

  useEffect(() => {
    let cancelled = false;
    const routerAddress = protocolAddresses.router;
    if (!contractsConfigured || !routerAddress) {
      setAvailablePoolRoutes({ kyberSwap: false, matcha: false });
      return () => { cancelled = true; };
    }
    void Promise.all([
      publicClient.readContract({ address: routerAddress, abi: routerAbi, functionName: 'KYBER_ROUTE_ID' }),
      publicClient.readContract({ address: routerAddress, abi: routerAbi, functionName: 'MATCHA_ROUTE_ID' }),
    ]).then(async ([kyberRouteId, matchaRouteId]) => {
      const [kyberRoute, matchaRoute] = await Promise.all([
        publicClient.readContract({
          address: routerAddress,
          abi: routerAbi,
          functionName: 'externalRoutes',
          args: [kyberRouteId],
        }),
        publicClient.readContract({
          address: routerAddress,
          abi: routerAbi,
          functionName: 'externalRoutes',
          args: [matchaRouteId],
        }),
      ]);
      if (!cancelled) {
        setAvailablePoolRoutes({ kyberSwap: kyberRoute[2], matcha: matchaRoute[2] });
      }
    }).catch(() => {
      if (!cancelled) setAvailablePoolRoutes({ kyberSwap: false, matcha: false });
    });
    return () => { cancelled = true; };
  }, []);

  const refreshRecoverablePools = useCallback(async (owner: Address) => {
    if (!protocolAddresses.registry) return [];
    setPoolRecoveryLoading(true);
    setPoolRecoveryMessage('');
    try {
      const count = await publicClient.readContract({
        address: protocolAddresses.registry,
        abi: registryAbi,
        functionName: 'marketCount',
      });
      if (count > 5_000n) throw new Error('The market registry is too large for safe browser recovery.');

      const poolIds: `0x${string}`[] = [];
      for (let offset = 0n; offset < count; offset += 100n) {
        const limit = count - offset > 100n ? 100n : count - offset;
        const page = await publicClient.readContract({
          address: protocolAddresses.registry,
          abi: registryAbi,
          functionName: 'getPoolIds',
          args: [offset, limit],
        });
        poolIds.push(...page);
      }

      const ownerKey = owner.toLowerCase();
      const ownedMarkets: { poolId: `0x${string}`; market: MarketRecord }[] = [];
      for (let offset = 0; offset < poolIds.length; offset += 20) {
        const page = poolIds.slice(offset, offset + 20);
        const records = await Promise.all(page.map((poolId) => publicClient.readContract({
          address: protocolAddresses.registry!,
          abi: registryAbi,
          functionName: 'getMarket',
          args: [poolId],
        })));
        records.forEach((market, index) => {
          if (market.creator.toLowerCase() === ownerKey) ownedMarkets.push({ poolId: page[index], market });
        });
      }

      const recovered: RecoverablePool[] = [];
      for (let offset = 0; offset < ownedMarkets.length; offset += 20) {
        const page = ownedMarkets.slice(offset, offset + 20);
        const results = await Promise.all(page.map(async ({ poolId, market }) => {
          const [liquidity, slot0] = await Promise.all([
            publicClient.readContract({
              address: STATE_VIEW_ADDRESS,
              abi: stateViewAbi,
              functionName: 'getLiquidity',
              args: [poolId],
            }),
            publicClient.readContract({
              address: STATE_VIEW_ADDRESS,
              abi: stateViewAbi,
              functionName: 'getSlot0',
              args: [poolId],
            }),
          ]);
          return {
            market,
            pool: {
              poolId,
              creator: market.creator,
              tokenA: market.currency0,
              tokenB: market.currency1,
              sqrtPriceX96: slot0[0],
              liquidity,
              active: market.active,
            },
          };
        }));
        recovered.push(...results);
      }
      setRecoverablePools(recovered);
      setPoolRegistrationMessage('');
      await Promise.all(recovered.slice(0, 20).map(({ pool }) => readPoolAssetRegistration(pool.poolId)));
      if (recovered.length === 0) setPoolRecoveryMessage('No pools created by this wallet were found in the onchain registry.');
      return recovered;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not read your pools from Robinhood Chain.';
      setPoolRecoveryMessage(message);
      return [];
    } finally {
      setPoolRecoveryLoading(false);
    }
  }, [readPoolAssetRegistration]);

  useEffect(() => {
    if (!contractsConfigured || !walletReady || !wallet.address) {
      setRecoverablePools([]);
      setCreatedPool(null);
      setPoolRecoveryMessage('');
      setPoolRecoveryLoading(false);
      setPoolAssetRegistrations({});
      setPoolCreationTransactionHash(null);
      return;
    }
    let cancelled = false;
    void refreshRecoverablePools(wallet.address).then((pools) => {
      if (cancelled) return;
      setCreatedPool((current) => {
        if (!current) return current;
        if (current.creator.toLowerCase() !== wallet.address?.toLowerCase()) return null;
        return pools.find(({ pool }) => pool.poolId === current.poolId)?.pool ?? current;
      });
    });
    return () => { cancelled = true; };
  }, [contractsConfigured, walletReady, wallet.address, refreshRecoverablePools]);

  useEffect(() => {
    if (!createdPool || poolAssetRegistrations[createdPool.poolId]?.crossChainReady) return;
    void readPoolAssetRegistration(createdPool.poolId);
    const timer = window.setInterval(() => void readPoolAssetRegistration(createdPool.poolId), 10_000);
    return () => window.clearInterval(timer);
  }, [
    createdPool?.poolId,
    poolAssetRegistrations[createdPool?.poolId ?? ""]?.crossChainReady,
    readPoolAssetRegistration,
  ]);

  useEffect(() => {
    if (!quote) return;
    const remaining = Math.max(0, quote.expiresAt - Date.now());
    const timer = window.setTimeout(() => {
      setQuote(null);
      setQuoteState('idle');
      setQuoteRefreshNonce((current) => current + 1);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [quote]);

  useEffect(() => {
    if (!canQuote) return;
    const timer = window.setTimeout(() => void requestQuote(), 350);
    return () => window.clearTimeout(timer);
  }, [canQuote, quoteInputKey, quoteRefreshNonce]);

  async function requestQuote() {
    if (!canQuote || !tokenA.info || !tokenB.info) return;
    const requestInputKey = quoteInputKey;
    setQuote(null);
    setQuoteState('loading');
    setQuoteMessage('');
    try {
      const specifiedAmount = parseUnits(amount, tokenA.info.decimals);
      const [directQuote, selectedPoolSlot] = await Promise.all([
        findBestDirectQuote(
          tokenA.info.address,
          tokenB.info.address,
          specifiedAmount,
          'exact-input',
          selectedTradePoolId ?? undefined,
        ),
        publicClient.readContract({
          address: STATE_VIEW_ADDRESS,
          abi: stateViewAbi,
          functionName: 'getSlot0',
          args: [selectedTradePoolId!],
        }),
      ]);
      if (latestQuoteInputKey.current !== requestInputKey) return;
      if (!directQuote || directQuote.amountOut <= 0n) {
        setQuoteState('empty');
        setQuoteMessage('No active registered Nullpools pool can back a route for this pair and size.');
        return;
      }

      const candidates: Omit<Quote, 'inputKey' | 'expiresAt'>[] = [{
        ...directQuote,
        provider: 'Nullpools Pools',
      }];
      const providerFailures: string[] = [];

      if (protocolAddresses.router) {
        const providers: ExternalProvider[] = ['KyberSwap', 'Matcha (0x API)'];
        const results = await Promise.allSettled(providers.map((provider) => requestExternalRouteQuote({
          provider,
          tokenIn: tokenA.info!.address,
          tokenOut: tokenB.info!.address,
          amountIn: specifiedAmount,
          routerAddress: protocolAddresses.router!,
        })));
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            providerFailures.push(`${providers[index]}: ${result.reason instanceof Error ? result.reason.message : 'quote unavailable'}`);
            return;
          }
          const externalQuote = result.value;
          if (!externalQuote) return;
          candidates.push({
            ...directQuote,
            amountIn: specifiedAmount,
            amountOut: externalQuote.amountOut,
            gasEstimate: externalQuote.gasEstimate,
            provider: externalQuote.provider,
            external: externalQuote,
          });
        });
      }
      if (latestQuoteInputKey.current !== requestInputKey) return;

      const selectedQuote = candidates.reduce((best, current) =>
        current.amountOut > best.amountOut ? current : best);
      setQuote({
        ...selectedQuote,
        priceImpactBps: calculatePriceImpactBps(selectedQuote, selectedPoolSlot[0], 'exact-input'),
        inputKey: requestInputKey,
        expiresAt: Date.now() + 30_000,
        routeNotice: providerFailures.length > 0
          ? `No valid quote was returned by ${providerFailures.join(' and ')}; only verified executable routes are compared.`
          : undefined,
      });
      setQuoteState('idle');
    } catch (error) {
      if (latestQuoteInputKey.current !== requestInputKey) return;
      setQuoteState('error');
      setQuoteMessage(error instanceof Error
        ? error.message
        : 'Robinhood Chain could not return a route quote.');
    }
  }

  async function waitForSuccessfulReceipt(hash: `0x${string}`) {
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error(`Transaction ${hash} reverted on Robinhood Chain.`);
    return receipt;
  }

  async function readPrivateInputBalance(requiredAmount: bigint): Promise<PrivateInputBalanceCheck> {
    setPrivateInputBalanceCheck(null);
    if (!strk20Wallet) throw new Error('Connect your STRK20 wallet from the Shadow tab before trading.');
    if (!inputNullTokenAddress) {
      throw new Error('This pool has no confirmed Starknet NullToken mapping for the selected input asset.');
    }
    if (!wallet.address || !protocolAddresses.router) {
      throw new Error('The Robinhood wallet-to-Starknet recipient mapping is not configured.');
    }
    if (requiredAmount <= 0n) throw new Error('Enter a positive input amount before checking the private balance.');

    setPrivateInputBalanceBusy(true);
    try {
      const [activeAddress, starknetChainId] = await Promise.all([
        walletV6.requestAccounts(strk20Wallet.wallet),
        walletV6.requestChainId(strk20Wallet.wallet),
      ]);
      if (
        !activeAddress[0]
        || BigInt(activeAddress[0]) !== BigInt(strk20Wallet.account.address)
        || BigInt(starknetChainId) !== BigInt(STRK20_MAINNET_CHAIN_ID)
      ) {
        throw new Error('Reconnect the mapped STRK20 wallet on Starknet Mainnet.');
      }

      const mappedRecipient = await publicClient.readContract({
        address: protocolAddresses.router,
        abi: routerAbi,
        functionName: 'starknetRecipientForWallet',
        args: [wallet.address],
      });
      if (BigInt(mappedRecipient) !== BigInt(strk20Wallet.account.address)) {
        throw new Error('The connected STRK20 account does not match the Robinhood wallet recipient mapping.');
      }

      const entries = await strk20Wallet.account.strk20Balances([
        normalizeStarknetAddress(inputNullTokenAddress),
      ]);
      const available = getStrk20PrivateTokenBalance(entries, inputNullTokenAddress);
      const check: PrivateInputBalanceCheck = {
        key: privateBalanceCheckKey,
        available,
        required: requiredAmount,
        sufficient: hasSufficientStrk20PrivateBalance(available, requiredAmount),
      };
      setPrivateInputBalanceCheck(check);
      return check;
    } finally {
      setPrivateInputBalanceBusy(false);
    }
  }

  async function executeSwap() {
    setTxStatus('idle');
    setTxMessage('');
    if (!wallet.isConnected || !wallet.address) {
      setTxStatus('error');
      setTxMessage('Connect your Robinhood wallet before trading.');
      return;
    }
    if (wallet.chainId !== ROBINHOOD_CHAIN_ID) {
      setTxStatus('error');
      setTxMessage('Switch to Robinhood Chain before trading.');
      return;
    }
    if (!quote || quote.inputKey !== quoteInputKey || Date.now() >= quote.expiresAt || !tokenA.info) {
      setTxStatus('error');
      setTxMessage('Get a fresh quote before trading.');
      return;
    }

    setTradeEligibilityChecking(true);
    setTxMessage('Checking the mapped STRK20 private input balance…');
    try {
      const inputBalance = await readPrivateInputBalance(quote.amountIn);
      if (!inputBalance.sufficient) {
        setTxStatus('error');
        setTxMessage('The connected STRK20 private balance is below the quoted input amount. Top up or reduce the amount; no Robinhood transaction was sent.');
        selectTab('shielded-notes');
        return;
      }

      if (!privateSwapExecutionEnabled) {
        setTxStatus('error');
        setTxMessage('Private balance verified. The STRK20 proof-backed callback is implemented, but live trading remains disabled until the deployed OApp/privacy-pool configuration and full settlement lifecycle are verified. No transaction was sent.');
        return;
      }

      if (!crossChainSettlementEnabled || !protocolAddresses.router) {
        setTxStatus('error');
        setTxMessage(crossChainSettlementBlocker);
        return;
      }

      setTxStatus('error');
      setTxMessage('The trade settlement path is not available in this build.');
    } catch (error) {
      setTxStatus('error');
      setTxMessage(error instanceof Error ? error.message : 'Trade requirements could not be verified.');
    } finally {
      setTradeEligibilityChecking(false);
    }
  }

  function refreshTradeRequirements() {
    setPrivacyAccountCheckNonce((current) => current + 1);
    setQuoteRefreshNonce((current) => current + 1);
  }

  async function addInitialLiquidity() {
    if (
      !createdPool || !walletReady || !wallet.client || !wallet.address
      || !protocolAddresses.registry || !protocolAddresses.factory || !tokenA.info || !tokenB.info
    ) {
      setTxStatus('error');
      setTxMessage('Create a pool and connect the same wallet on Robinhood Chain before adding liquidity.');
      return;
    }
    if (createdPool.liquidity > 0n) {
      setTxStatus('error');
      setTxMessage('This pool already has liquidity. Resume by activating it instead of minting another initial position.');
      return;
    }
    if (
      createdPool.tokenA.toLowerCase() !== tokenA.info.address.toLowerCase()
      || createdPool.tokenB.toLowerCase() !== tokenB.info.address.toLowerCase()
    ) {
      setTxStatus('error');
      setTxMessage('The token fields no longer match the created pool. Restore the original token addresses.');
      return;
    }

    setTxStatus('approving');
    setTxMessage('Reading the pool key and exact token allowances for PositionManager.');
    setTxHash(null);
    try {
      const market = await publicClient.readContract({
        address: protocolAddresses.registry,
        abi: registryAbi,
        functionName: 'getMarket',
        args: [createdPool.poolId],
      });
      const poolKey: PoolKey = {
        currency0: market.currency0,
        currency1: market.currency1,
        fee: market.poolFee,
        tickSpacing: market.tickSpacing,
        hooks: market.hook,
      };
      const amountA = parseUnits(liquidityA, tokenA.info.decimals);
      const amountB = parseUnits(liquidityB, tokenB.info.decimals);
      const amount0 = createdPool.tokenA.toLowerCase() === market.currency0.toLowerCase() ? amountA : amountB;
      const amount1 = createdPool.tokenA.toLowerCase() === market.currency0.toLowerCase() ? amountB : amountA;
      const { liquidity: liquidityAmount, tickLower, tickUpper } = calculateFullRangeLiquidity(
        amount0,
        amount1,
        createdPool.sqrtPriceX96,
        market.tickSpacing,
      );
      const maxUint128 = (1n << 128n) - 1n;
      if (amount0 > maxUint128 || amount1 > maxUint128) throw new Error('Each token amount must fit in the PositionManager uint128 limit.');
      const amount0Max = amount0;
      const amount1Max = amount1;
      if (amount0Max === 0n || amount1Max === 0n) throw new Error('Both token amounts must be greater than zero.');

      const block = await publicClient.getBlock({ blockTag: 'latest' });
      const permitExpiration = Number(block.timestamp + 3_600n);
      const maxUint160 = (1n << 160n) - 1n;
      for (const [tokenAddress, amount] of [
        [market.currency0, amount0Max],
        [market.currency1, amount1Max],
      ] as const) {
        if (tokenAddress === NATIVE_CURRENCY_ADDRESS) continue;
        if (amount > maxUint160) throw new Error('Token amount exceeds Permit2 allowance limits.');

        const tokenAllowance = await publicClient.readContract({
          address: tokenAddress,
          abi: erc20WriteAbi,
          functionName: 'allowance',
          args: [wallet.address, PERMIT2_ADDRESS],
        });
        if (tokenAllowance < amount) {
          const approvalHash = await wallet.client.writeContract({
            address: tokenAddress,
            abi: erc20WriteAbi,
            functionName: 'approve',
            args: [PERMIT2_ADDRESS, amount],
            account: wallet.address,
            chain: robinhoodChain,
          });
          setTxHash(approvalHash);
          setTxMessage(`Confirm the exact Permit2 token approval for ${tokenAddress}.`);
          await waitForSuccessfulReceipt(approvalHash);
        }

        const [permitAmount, expiration] = await publicClient.readContract({
          address: PERMIT2_ADDRESS,
          abi: permit2Abi,
          functionName: 'allowance',
          args: [wallet.address, tokenAddress, POSITION_MANAGER_ADDRESS],
        });
        if (permitAmount < amount || expiration <= Number(block.timestamp)) {
          const permitHash = await wallet.client.writeContract({
            address: PERMIT2_ADDRESS,
            abi: permit2Abi,
            functionName: 'approve',
            args: [tokenAddress, POSITION_MANAGER_ADDRESS, amount, permitExpiration],
            account: wallet.address,
            chain: robinhoodChain,
          });
          setTxHash(permitHash);
          setTxMessage(`Confirm the exact PositionManager allowance for ${tokenAddress}.`);
          await waitForSuccessfulReceipt(permitHash);
        }
      }

      const poolKeyComponents = [
        { name: 'currency0', type: 'address' },
        { name: 'currency1', type: 'address' },
        { name: 'fee', type: 'uint24' },
        { name: 'tickSpacing', type: 'int24' },
        { name: 'hooks', type: 'address' },
      ] as const;
      const mintParams = encodeAbiParameters(
        [
          { name: 'poolKey', type: 'tuple', components: poolKeyComponents },
          { name: 'tickLower', type: 'int24' },
          { name: 'tickUpper', type: 'int24' },
          { name: 'liquidity', type: 'uint256' },
          { name: 'amount0Max', type: 'uint128' },
          { name: 'amount1Max', type: 'uint128' },
          { name: 'owner', type: 'address' },
          { name: 'hookData', type: 'bytes' },
        ] as const,
        [poolKey, tickLower, tickUpper, liquidityAmount, amount0Max, amount1Max, wallet.address, '0x'],
      );
      const settleParams = encodeAbiParameters(
        [{ name: 'currency0', type: 'address' }, { name: 'currency1', type: 'address' }] as const,
        [market.currency0, market.currency1],
      );
      const unlockData = encodeAbiParameters(
        [{ name: 'actions', type: 'bytes' }, { name: 'params', type: 'bytes[]' }] as const,
        ['0x020d', [mintParams, settleParams]],
      );

      setTxStatus('submitting');
      setTxMessage('Minting a full-range liquidity position to your wallet through the official PositionManager.');
      const nativeAmount = market.currency0 === NATIVE_CURRENCY_ADDRESS
        ? amount0Max
        : market.currency1 === NATIVE_CURRENCY_ADDRESS
          ? amount1Max
          : 0n;
      const mintSimulation = await publicClient.simulateContract({
        address: POSITION_MANAGER_ADDRESS,
        abi: positionManagerAbi,
        functionName: 'modifyLiquidities',
        args: [unlockData, BigInt(Math.floor(Date.now() / 1_000) + 300)],
        account: wallet.address,
        value: nativeAmount,
      });
      const mintHash = await wallet.client.writeContract(mintSimulation.request);
      setTxHash(mintHash);
      setTxStatus('confirming');
      setTxMessage('Liquidity position submitted. Waiting for the confirmed receipt.');
      await waitForSuccessfulReceipt(mintHash);
      const confirmedLiquidity = await publicClient.readContract({
        address: STATE_VIEW_ADDRESS,
        abi: stateViewAbi,
        functionName: 'getLiquidity',
        args: [createdPool.poolId],
      });
      setCreatedPool((current) => current ? { ...current, liquidity: confirmedLiquidity } : current);
      if (confirmedLiquidity === 0n) throw new Error('The position transaction succeeded but the pool still reports zero liquidity.');

      const activationHash = await wallet.client.writeContract({
        address: protocolAddresses.factory,
        abi: factoryAbi,
        functionName: 'activateMarket',
        args: [createdPool.poolId],
        account: wallet.address,
        chain: robinhoodChain,
      });
      setTxHash(activationHash);
      setTxMessage('Liquidity confirmed. Waiting for the factory to verify live liquidity and activate the market.');
      await waitForSuccessfulReceipt(activationHash);
      setCreatedPool((current) => current ? { ...current, liquidity: confirmedLiquidity, active: true } : current);
      void refreshRecoverablePools(wallet.address);
      setTxStatus('success');
      setTxMessage('Liquidity position confirmed and the market is active. Your position is an NFT in PositionManager.');
    } catch (error) {
      setTxStatus('error');
      setTxMessage(error instanceof Error ? error.message : 'Liquidity could not be confirmed.');
    }
  }

  async function activateCreatedPool() {
    if (
      !createdPool || createdPool.creator.toLowerCase() !== wallet.address?.toLowerCase()
      || createdPool.liquidity === 0n || !walletReady || !wallet.client || !wallet.address || !protocolAddresses.factory
    ) {
      setTxStatus('error');
      setTxMessage('The pool must have live liquidity before activation.');
      return;
    }
    try {
      setTxStatus('submitting');
      setTxMessage('Requesting the factory to verify live pool liquidity.');
      const hash = await wallet.client.writeContract({
        address: protocolAddresses.factory,
        abi: factoryAbi,
        functionName: 'activateMarket',
        args: [createdPool.poolId],
        account: wallet.address,
        chain: robinhoodChain,
      });
      setTxHash(hash);
      setTxStatus('confirming');
      await waitForSuccessfulReceipt(hash);
      setCreatedPool((current) => current ? { ...current, active: true } : current);
      void refreshRecoverablePools(wallet.address);
      setTxStatus('success');
      setTxMessage('Market activation confirmed on Robinhood Chain.');
    } catch (error) {
      setTxStatus('error');
      setTxMessage(error instanceof Error ? error.message : 'Market activation failed.');
    }
  }

  function selectRecoverablePool(recovered: RecoverablePool) {
    setCreatedPool(recovered.pool);
    setTokenAAddress(recovered.market.currency0);
    setTokenBAddress(recovered.market.currency1);
    setLiquidityA('');
    setLiquidityB('');
    setTxStatus('idle');
    setTxMessage('');
    selectCreatePoolView('create');
  }

  async function preflightPoolCreation() {
    setTxStatus('idle');
    setTxMessage('');
    if (!contractsConfigured) {
      setTxStatus('error');
      setTxMessage('Pool contracts are not configured.');
      return;
    }
    if (!walletReady || !wallet.address || !wallet.client) {
      setTxStatus('error');
      setTxMessage('Connect a wallet on Robinhood Chain to create a pool.');
      return;
    }
    if (tokenA.status !== 'verified' || tokenB.status !== 'verified' || !tokenA.info || !tokenB.info) {
      setTxStatus('error');
      setTxMessage('Verify both token contracts before continuing.');
      return;
    }
    if (!normalizedA || !normalizedB || normalizedA === normalizedB) {
      setTxStatus('error');
      setTxMessage('Enter two different token contract addresses.');
      return;
    }
    try {
      const amountA = safeParseUnits(liquidityA, tokenA.info.decimals);
      const amountB = safeParseUnits(liquidityB, tokenB.info.decimals);
      if (amountA === undefined || amountB === undefined || amountA <= 0n || amountB <= 0n) {
        throw new Error('Enter positive initial deposits for both tokens. The opening price is derived from these amounts.');
      }
      const sqrtPriceX96 = sqrtPriceX96FromAmounts(
        amountA,
        amountB,
        tokenA.info.address,
        tokenB.info.address,
      );
      const hook = await publicClient.readContract({
        address: protocolAddresses.factory!,
        abi: factoryAbi,
        functionName: 'hook',
      });
      const [currency0, currency1] = BigInt(normalizedA) < BigInt(normalizedB)
        ? [normalizedA, normalizedB]
        : [normalizedB, normalizedA];
      const poolId = keccak256(encodeAbiParameters(
        [{
          type: 'tuple',
          components: [
            { name: 'currency0', type: 'address' },
            { name: 'currency1', type: 'address' },
            { name: 'fee', type: 'uint24' },
            { name: 'tickSpacing', type: 'int24' },
            { name: 'hooks', type: 'address' },
          ],
        }],
        [{ currency0, currency1, fee: 3_000, tickSpacing: 60, hooks: hook }],
      ));
      const existing = await publicClient.readContract({
        address: protocolAddresses.registry!,
        abi: registryAbi,
        functionName: 'getMarket',
        args: [poolId],
      });
      if (Number(existing.registeredAtBlock) !== 0) {
        setTxStatus('error');
        setTxMessage('This token pair already has a pool with the configured fee and hook.');
        return;
      }
      setTxStatus('submitting');
      setTxMessage('Review the wallet request to initialize this inactive pool at the deposit-implied opening ratio.');
      const hash = await wallet.client.writeContract({
        address: protocolAddresses.factory!,
        abi: factoryAbi,
        functionName: 'createPool',
        args: [tokenA.info.address, tokenB.info.address, 3_000, 60, sqrtPriceX96],
        account: wallet.address,
        chain: robinhoodChain,
        value: parseEther('0.001'),
      });
      setTxHash(hash);
      setPoolCreationTransactionHash(hash);
      setTxStatus('confirming');
      setTxMessage('Pool initialization submitted. Waiting for its confirmed event.');
      const receipt = await waitForSuccessfulReceipt(hash);
      const initialized = parseEventLogs({
        abi: factoryAbi,
        logs: receipt.logs,
        eventName: 'PoolInitialized',
        strict: true,
      }).find((event) => event.address.toLowerCase() === protocolAddresses.factory!.toLowerCase());
      if (!initialized) {
        throw new Error('The transaction succeeded but did not emit the expected pool initialization event.');
      }
      setCreatedPool({
        poolId: initialized.args.poolId,
        creator: wallet.address,
        tokenA: tokenA.info.address,
        tokenB: tokenB.info.address,
        sqrtPriceX96: initialized.args.sqrtPriceX96,
        liquidity: 0n,
        active: false,
      });
      setTxStatus('success');
      setTxMessage('Pool initialized and left inactive. Add the two seed deposits to create liquidity and activate routing.');
    } catch (error) {
      setTxStatus('error');
      setTxMessage(error instanceof Error ? error.message : 'Pool availability could not be verified.');
    }
  }

  const outputRaw = quote?.amountOut ?? 0n;
  const minimumReceivedRaw = quote ? quote.amountOut * 9_950n / 10_000n : 0n;
  const canExecuteQuote = Boolean(
    quote
      && quote.inputKey === quoteInputKey
      && Date.now() < quote.expiresAt
      && quote.amountIn > 0n
      && (!wallet.isConnected || (
        walletReady
        && hasCurrentPrivateInputBalance
        && privateSwapExecutionEnabled
      )),
  );
  const transactionPending = txStatus === 'approving' || txStatus === 'submitting' || txStatus === 'confirming';
  const needsNetworkSwitch = wallet.isConnected && wallet.chainId !== ROBINHOOD_CHAIN_ID;
  const tradeGateState: TradeGateState = (() => {
    if (!wallet.isConnected) return 'connect-wallet';
    if (needsNetworkSwitch) return 'switch-network';
    if (!walletReady) return 'connect-wallet';
    if (
      strk20Wallet
      && inputNullTokenAddress
      && privateInputBalanceCheck?.key === privateBalanceCheckKey
      && privateInputBalanceCheck.sufficient
    ) return 'private-swap-unavailable';
    return 'private-balance-unavailable';
  })();
  const canAddLiquidity = Boolean(
    createdPool && createdPool.creator.toLowerCase() === wallet.address?.toLowerCase()
      && createdPool.liquidity === 0n && !createdPool.active && walletReady && tokenA.status === 'verified' && tokenB.status === 'verified'
      && createdPool.tokenA.toLowerCase() === tokenA.info?.address.toLowerCase()
      && createdPool.tokenB.toLowerCase() === tokenB.info?.address.toLowerCase()
      && liquidityA && liquidityB && !transactionPending,
  );
  const impliedDepositRatio = (() => {
    const decimalsA = tokenA.info?.decimals ?? 18;
    const decimalsB = tokenB.info?.decimals ?? 18;
    const amountA = safeParseUnits(liquidityA, decimalsA);
    const amountB = safeParseUnits(liquidityB, decimalsB);
    if (amountA === undefined || amountB === undefined || amountA <= 0n || amountB <= 0n) {
      return 'Enter both deposits';
    }

    const displayScale = 10n ** 36n;
    const numerator = amountB * (10n ** BigInt(decimalsA)) * displayScale;
    const denominator = amountA * (10n ** BigInt(decimalsB));
    const ratio = Number(formatUnits(numerator / denominator, 36));
    return Number.isFinite(ratio)
      ? `1 ${tokenA.info?.symbol ?? 'Token A'} = ${ratio.toLocaleString(undefined, { maximumSignificantDigits: 8 })} ${tokenB.info?.symbol ?? 'Token B'}`
      : 'Unavailable';
  })();

  return (
    <main className="exchange-shell">
      <header className="exchange-header">
        <div className="exchange-brand-group">
          <Link className="exchange-brand" href="/" data-testid="link-exchange-home" aria-label="Nullpools home">
            <img className="nullpools-logo" src="/nullpools-logo.png" alt="" aria-hidden="true" width="25" height="25" />
            <span>NULLPOOLS</span><span className="brand-divider">/</span><span className="brand-section">EXCHANGE · ROBINHOOD CHAIN · 4663</span>
          </Link>
          <Link className="exchange-network-back" href="/exchange" data-testid="link-exchange-networks">Networks</Link>
        </div>
        <nav className="exchange-nav" role="tablist" aria-label="Exchange sections">
          {exchangeTabs.map((tab) => (
            <button
              key={tab.value}
              id={`exchange-tab-${tab.value}`}
              className="exchange-tab"
              type="button"
              role="tab"
              value={tab.value}
              aria-selected={activeTab === tab.value}
              aria-controls={tab.value}
              tabIndex={activeTab === tab.value ? 0 : -1}
              onClick={() => selectTab(tab.value)}
              onKeyDown={handleTabKeyDown}
              data-testid={tab.testId}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        {projectId ? <WalletConnectButton onWalletChange={handleWalletChange} /> : null}
      </header>

      <div className="exchange-main">
        <div className="exchange-layout trade-layout" id="trade" role="tabpanel" aria-labelledby="exchange-tab-trade" tabIndex={0} hidden={activeTab !== 'trade'}>
          <div className="feature-tabs" role="tablist" aria-label="Trade sections">
            <button type="button" role="tab" aria-selected={tradeView === 'main'} onClick={() => selectTradeView('main')}>Swap</button>
            <button type="button" role="tab" aria-selected={tradeView === 'history'} onClick={() => selectTradeView('history')}>History</button>
          </div>
          <section className="trade-panel" aria-labelledby="trade-title" hidden={tradeView !== 'main'}>
            <div className="panel-heading">
              <div><h2 id="trade-title">Trade</h2></div>
            </div>
            <div className="pool-discovery">
              <label className="sr-only" htmlFor="pool-search-input">Search token, pair, or Pool ID</label>
              <input
                id="pool-search-input"
                className="pool-discovery-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="Search token, pair, or Pool ID"
                value={poolSearchInput}
                onChange={(event) => {
                  setPoolSearchInput(event.currentTarget.value);
                  setSelectedTradePoolId(null);
                  setQuote(null);
                  setQuoteState('idle');
                  setQuoteMessage('');
                }}
                aria-describedby="pool-search-status"
                data-testid="input-pool-search"
              />
              {(poolSearchMessage || poolSearchStatus === 'loading') && (
                <p
                  id="pool-search-status"
                  className={`pool-search-status is-${poolSearchStatus}`}
                  role={poolSearchStatus === 'error' || poolSearchStatus === 'invalid' ? 'alert' : 'status'}
                  data-testid="status-pool-search"
                >{poolSearchMessage || 'Searching registered pools…'}</p>
              )}
              {poolSearchResults.length > 0 && (
                <div className="pool-search-results" role="region" aria-label="Matching registered pools" data-testid="list-pool-search-results">
                  {poolSearchResults.map((pool) => {
                    const selected = selectedTradePoolId?.toLowerCase() === pool.poolId.toLowerCase();
                    const registrations = poolAssetRegistrations[pool.poolId];
                    const registrationSummary = registrations
                      ? registrations.crossChainReady
                        ? 'Both token representations are verified'
                        : registrations.assets.map((asset) => `${asset.symbol}: ${asset.status.replaceAll('_', ' ')}`).join(' · ')
                      : selected
                        ? 'Registration could not be verified yet'
                        : 'Select pool to verify token registrations';
                    return (
                      <article className={`pool-search-result${selected ? ' is-selected' : ''}`} key={pool.poolId} data-testid={`pool-search-result-${pool.poolId.slice(2, 10)}`}>
                        <div className="pool-search-result-heading">
                          <strong className="pool-pair-name">
                            {pool.token0.metadataVerified ? pool.token0.symbol : pool.token0.address.slice(0, 8)}
                            {' / '}
                            {pool.token1.metadataVerified ? pool.token1.symbol : pool.token1.address.slice(0, 8)}
                          </strong>
                          <span>{(pool.market.poolFee / 10_000).toFixed(2)}% fee</span>
                        </div>
                        <p className="pool-liquidity-state">{pool.liquidity > 0n && pool.market.active ? 'Liquidity available' : 'No tradable liquidity'}</p>
                        <details className="pool-result-details">
                          <summary>Pool details</summary>
                          <div className="pool-search-result-data">
                            <span>Pool ID</span><code>{pool.poolId}</code>
                            <span>Hook</span><code>{pool.market.hook}</code>
                            <span>Tick spacing</span><strong>{pool.market.tickSpacing}</strong>
                            <span>Onchain liquidity units</span><code>{pool.liquidity.toString()}</code>
                            <span>Token metadata</span><strong>
                              {pool.token0.metadataVerified && pool.token1.metadataVerified ? 'Verified' : 'Unavailable'}
                            </strong>
                            <span>Token registration</span><strong>{registrationSummary}</strong>
                          </div>
                        </details>
                        <button
                          type="button"
                          className="exchange-button exchange-button-muted pool-select-action"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedTradePoolId(pool.poolId);
                            setTokenAAddress(pool.market.currency0);
                            setTokenBAddress(pool.market.currency1);
                            setAmount('');
                            setQuote(null);
                            setQuoteState('idle');
                            setQuoteMessage('');
                            void readPoolAssetRegistration(pool.poolId);
                          }}
                          data-testid={`button-select-pool-${pool.poolId.slice(2, 10)}`}
                        >{selected ? 'Selected pool' : 'Select pool'}</button>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            {selectedTradePool ? (
              <section className="trade-swap-card" aria-label="Swap details">
                <div className="selected-pool-summary">
                  <strong>
                    {selectedTradePool.token0.metadataVerified ? selectedTradePool.token0.symbol : selectedTradePool.token0.address.slice(0, 8)}
                    {' / '}
                    {selectedTradePool.token1.metadataVerified ? selectedTradePool.token1.symbol : selectedTradePool.token1.address.slice(0, 8)}
                  </strong>
                  <span>{(selectedTradePool.market.poolFee / 10_000).toFixed(2)}% pool fee</span>
                </div>
                {(!selectedTradePool.market.active || selectedTradePool.liquidity === 0n) && (
                  <p className="trade-inline-status" role="status">This pool has no tradable liquidity right now.</p>
                )}
                <div className="swap-token-card">
                  <div className="swap-field-heading">
                    <label htmlFor="amount-in">You pay</label>
                    <select
                      id="trade-token-in"
                      aria-label="Input token"
                      value={tokenAAddress.toLowerCase() === selectedTradePool.market.currency0.toLowerCase()
                        ? selectedTradePool.market.currency0 : selectedTradePool.market.currency1}
                      onChange={(event) => {
                        const nextInput = event.currentTarget.value as Address;
                        const nextOutput = nextInput.toLowerCase() === selectedTradePool.market.currency0.toLowerCase()
                          ? selectedTradePool.market.currency1 : selectedTradePool.market.currency0;
                        setTokenAAddress(nextInput);
                        setTokenBAddress(nextOutput);
                        setAmount('');
                      }}
                      data-testid="select-trade-token-in"
                    >
                      <option value={selectedTradePool.market.currency0}>{selectedTradePool.token0.symbol}</option>
                      <option value={selectedTradePool.market.currency1}>{selectedTradePool.token1.symbol}</option>
                    </select>
                  </div>
                  <div className="swap-amount-control">
                    <input
                      id="amount-in"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={amount}
                      disabled={!selectedTradePool.market.active || selectedTradePool.liquidity === 0n}
                      onChange={(event) => setAmount(event.target.value)}
                      data-testid="input-swap-amount"
                    />
                    <span>{tokenA.info?.symbol ?? '—'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="trade-direction-switch"
                  aria-label="Switch trade direction"
                  onClick={() => {
                    setTokenAAddress(tokenBAddress);
                    setTokenBAddress(tokenAAddress);
                    setAmount('');
                  }}
                  data-testid="button-switch-trade-direction"
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                    <path d="M4 6h11M12 3l3 3-3 3M16 14H5m3-3-3 3 3 3" />
                  </svg>
                </button>
                <div className="swap-token-card swap-receive-card">
                  <div className="swap-field-heading">
                    <span>You receive</span>
                    <span className="swap-output-token">{tokenB.info?.symbol ?? '—'}</span>
                  </div>
                  <div className="swap-output-amount" data-testid="status-swap-output">
                    <strong>
                      {quote && quote.inputKey === quoteInputKey && tokenB.info
                        ? formatUnits(outputRaw, tokenB.info.decimals)
                        : '—'}
                    </strong>
                    <span>{tokenB.info?.symbol ?? ''}</span>
                  </div>
                  <p className="trade-inline-status" role="status" aria-live="polite">
                    {quoteState === 'loading'
                      ? 'Getting a fresh quote…'
                      : quoteState === 'error' || quoteState === 'empty'
                        ? quoteMessage
                        : quote ? `${quote.provider} quote · valid for 30 seconds` : 'The estimated output appears here.'}
                  </p>
                </div>
                {quote && quote.inputKey === quoteInputKey && tokenA.info && tokenB.info && (
                  <div className="quote-summary" data-testid="status-quote-result">
                    <div><span>Minimum received · 0.50% slippage</span><strong>{formatUnits(minimumReceivedRaw, tokenB.info.decimals)} {tokenB.info.symbol}</strong></div>
                    <div><span>Price impact</span><strong>{formatImpactBps(quote.priceImpactBps)}</strong></div>
                    <details className="quote-fee-details">
                      <summary>Fee and route details</summary>
                      <div className="fee-lines">
                        <div><span>Route</span><span>{quote.external ? `${quote.provider} via Nullpools Router` : `Selected pool · ${quote.poolId.slice(0, 10)}…`}</span></div>
                        <div><span>Estimated gas</span><span>{quote.gasEstimate?.toLocaleString() ?? 'Unavailable'} units</span></div>
                        <div><span>Protocol fee</span><span>1% of gross swap output</span></div>
                        <div><span>Pool creator</span><span>0.5% of output</span></div>
                        <div><span>Liquidity providers</span><span>0.3% of output</span></div>
                        <div className="net-line"><span>Nullpools treasury</span><strong>0.2% of output</strong></div>
                      </div>
                      {quote.routeNotice && <p className="quote-disclaimer">{quote.routeNotice}</p>}
                    </details>
                  </div>
                )}
                {quote && quote.inputKey === quoteInputKey && (
                  <section className={`trade-prerequisite is-${tradeGateState}`} role="status" data-testid="status-trade-prerequisite">
                    <p>
                      {tradeGateState === 'connect-wallet' && 'Connect your wallet to verify your STRK20 privacy account.'}
                      {tradeGateState === 'switch-network' && 'Switch to Robinhood Chain (4663) before trading.'}
                      {tradeGateState === 'private-balance-unavailable' && (
                        !strk20Wallet
                          ? 'Connect your Starknet STRK20 wallet in Shield to read the private balance for this input asset.'
                          : !inputNullTokenAddress
                            ? 'This pool has no confirmed Starknet NullToken mapping for the selected input asset.'
                            : privateInputBalanceCheck?.key === privateBalanceCheckKey
                              ? privateInputBalanceCheck.sufficient
                              ? 'STRK20 private input balance verified. The official proof-backed request callback is implemented; trading remains disabled until the deployed OApp and complete cross-chain settlement are verified.'
                                : 'The STRK20 private balance is below the quoted input amount. Top up or reduce the amount.'
                              : 'Check the selected input token in your connected STRK20 private account before trading.'
                      )}
                      {tradeGateState === 'private-swap-unavailable' && 'STRK20 private input balance verified. The proof-backed request callback is implemented, but live execution remains gated pending deployed configuration and end-to-end settlement verification.'}
                    </p>
                    {tradeGateState === 'connect-wallet' && (
                      <button type="button" className="exchange-button secondary-button" onClick={() => void openWalletModal()} data-testid="button-trade-connect-wallet">
                        Connect wallet
                      </button>
                    )}
                    {tradeGateState === 'switch-network' && wallet.switchToRobinhood && (
                      <button type="button" className="exchange-button secondary-button" onClick={() => void wallet.switchToRobinhood?.()} data-testid="button-trade-switch-network">
                        Switch to Robinhood Chain
                      </button>
                    )}
                    {tradeGateState === 'private-balance-unavailable' && !strk20Wallet && (
                      <button type="button" className="exchange-button secondary-button" onClick={() => selectTab('shielded-notes')} data-testid="button-trade-connect-strk20">
                        Connect STRK20 wallet in Shield
                      </button>
                    )}
                    {(tradeGateState === 'private-balance-unavailable' || tradeGateState === 'private-swap-unavailable')
                      && strk20Wallet && inputNullTokenAddress && quote && (
                      <button
                        type="button"
                        className="exchange-button secondary-button"
                        disabled={privateInputBalanceBusy || tradeEligibilityChecking}
                        onClick={() => void readPrivateInputBalance(quote.amountIn).catch((error) => {
                          setTxStatus('error');
                          setTxMessage(error instanceof Error ? error.message : 'STRK20 private balance could not be verified.');
                        })}
                        data-testid="button-trade-check-private-balance"
                      >
                        {privateInputBalanceBusy ? 'Checking private balance…' : tradeGateState === 'private-swap-unavailable' ? 'Recheck STRK20 private balance' : 'Check STRK20 private balance'}
                      </button>
                    )}
                    {(tradeGateState === 'private-balance-unavailable' || tradeGateState === 'private-swap-unavailable')
                      && privateInputBalanceCheck?.key === privateBalanceCheckKey
                      && tokenA.info && (
                        <p className="trade-inline-status" data-testid="status-strk20-private-input-balance">
                          Available private balance: {formatUnits(privateInputBalanceCheck.available, tokenA.info.decimals)} {tokenA.info.symbol}
                          {' · '}Quoted input: {formatUnits(privateInputBalanceCheck.required, tokenA.info.decimals)} {tokenA.info.symbol}
                        </p>
                      )}
                  </section>
                )}
                <button
                  type="button"
                  className="exchange-button quote-button swap-action"
                  onClick={() => !wallet.isConnected
                    ? void openWalletModal()
                    : needsNetworkSwitch
                      ? void wallet.switchToRobinhood?.()
                      : void executeSwap()}
                  disabled={
                    !crossChainSettlementEnabled || !protocolAddresses.router || transactionPending || tradeEligibilityChecking
                    || (wallet.isConnected && !needsNetworkSwitch && !walletReady)
                    || (needsNetworkSwitch && !wallet.switchToRobinhood)
                    || !canExecuteQuote
                  }
                  data-testid="button-execute-swap"
                >
                  {tradeEligibilityChecking
                    ? 'Checking privacy account…'
                    : transactionPending
                    ? 'Submitting…'
                    : !wallet.isConnected && crossChainSettlementEnabled
                      ? 'Login or Create Account'
                      : needsNetworkSwitch && wallet.isConnected
                        ? 'Switch to Robinhood Chain'
                        : 'Swap'}
                </button>
                {!crossChainSettlementEnabled && (
                  <details className="execution-details">
                    <summary>Why is Swap unavailable?</summary>
                    <p>{crossChainSettlementBlocker}</p>
                  </details>
                )}
              </section>
            ) : (
              <div className="trade-pool-prompt" role="status" data-testid="status-trade-pool-required">
                Search for a registered pool to see its swap details.
              </div>
            )}
            {txMessage && <div className={`notice ${txStatus === 'error' ? 'notice-warning' : 'notice-neutral'}`} role={txStatus === 'error' ? 'alert' : 'status'} data-testid="status-transaction">{txMessage}</div>}
            {txHash && <a className="form-hint" href={`https://robinhoodchain.blockscout.com/tx/${txHash}`} target="_blank" rel="noreferrer">View transaction receipt</a>}
          </section>
          <ExchangeHistoryPanel
            walletAddress={wallet.address}
            scope="trade"
            active={activeTab === 'trade' && tradeView === 'history'}
          />
        </div>

        <section className="pool-section aggregator-workspace" id="create-pool" role="tabpanel" aria-labelledby="exchange-tab-create-pool" tabIndex={0} hidden={activeTab !== 'create-pool'} data-testid="panel-create-aggregator">
          <div className="aggregator-heading">
            <div>
              <span className="aggregator-eyebrow">CREATOR WORKSPACE <span>·</span> ROBINHOOD CHAIN</span>
              <h2 id="pool-title">Create Aggregator Pool</h2>
              <p>Pair verified assets, review the deposit-implied opening ratio, and inspect which routes are genuinely available.</p>
            </div>
            <div className="aggregator-readiness" role="status" data-testid="status-aggregator-deployment">
              <span className="status-led" />
              <span>{contractsConfigured ? 'Attestation unavailable' : 'Contracts not configured'}</span>
            </div>
          </div>
          <div className="feature-tabs pool-view-tabs" role="tablist" aria-label="Creator aggregator sections">
            <button type="button" role="tab" aria-selected={createPoolView === 'create'} onClick={() => selectCreatePoolView('create')} data-testid="tab-create-aggregator">Create</button>
            <button type="button" role="tab" aria-selected={createPoolView === 'my-pools'} onClick={() => selectCreatePoolView('my-pools')} data-testid="tab-aggregator-my-pools">My Pools</button>
          </div>
          <div className="pool-form" hidden={createPoolView !== 'create'}>
            <div className="pool-create-layout">
              <div className="pool-create-main">
                <section className="aggregator-step" aria-labelledby="pair-step-title">
                  <div className="aggregator-step-heading">
                    <span className="aggregator-step-index">01</span>
                    <div><h3 id="pair-step-title">Choose the pair</h3><p>Token identity and decimals are read from Robinhood Chain.</p></div>
                    <span className="step-source">ONCHAIN READ</span>
                  </div>
                  <div className="pool-inputs">
                    <TokenField label="Token A" value={tokenAAddress} onChange={setTokenAAddress} state={tokenA} testId="input-aggregator-token-a-address" />
                    <TokenField label="Token B" value={tokenBAddress} onChange={setTokenBAddress} state={tokenB} testId="input-aggregator-token-b-address" />
                  </div>
                </section>
                <section className="aggregator-step" aria-labelledby="deposit-step-title">
                  <div className="aggregator-step-heading">
                    <span className="aggregator-step-index">02</span>
                    <div><h3 id="deposit-step-title">Set initial deposits</h3><p>The ratio below is derived from these amounts, not entered as a price.</p></div>
                  </div>
                  <div className="pool-inputs pool-initial-deposits">
                    <div className="field-group">
                      <label htmlFor="pool-initial-a">Token A deposit</label>
                      <input id="pool-initial-a" type="number" min="0" step="any" placeholder="0.00" value={liquidityA} onChange={(event) => setLiquidityA(event.target.value)} data-testid="input-initial-liquidity-a" />
                      <BalanceActions balance={tokenABalance} decimals={tokenA.info?.decimals ?? 18} loading={balanceLoading} onSet={setLiquidityA} testId="button-liquidity-a-balance" />
                    </div>
                    <div className="field-group">
                      <label htmlFor="pool-initial-b">Token B deposit</label>
                      <input id="pool-initial-b" type="number" min="0" step="any" placeholder="0.00" value={liquidityB} onChange={(event) => setLiquidityB(event.target.value)} data-testid="input-initial-liquidity-b" />
                      <BalanceActions balance={tokenBBalance} decimals={tokenB.info?.decimals ?? 18} loading={balanceLoading} onSet={setLiquidityB} testId="button-liquidity-b-balance" />
                    </div>
                  </div>
                </section>
                <section className="pool-reference-block deposit-ratio-block" aria-live="polite" data-testid="status-implied-deposit-ratio">
                  <div><span className="aggregator-eyebrow">DEPOSIT-IMPLIED OPENING RATIO</span><h3>{impliedDepositRatio}</h3></div>
                  <p>The factory initializes at this deposit-implied ratio. Check independent offchain quotes before creating; the pool stays inactive until seed liquidity is added.</p>
                </section>
                <section className="pool-reference-block market-reference-block" role="status" data-testid="status-independent-market-reference">
                  <div className="reference-heading">
                    <span className="aggregator-eyebrow">OFFCHAIN MARKET REFERENCE</span>
                    <span className="reference-unavailable">
                      {poolReferenceStatus === 'loading' ? 'CHECKING' : poolReferenceQuote ? 'INFORMATIONAL' : 'UNAVAILABLE'}
                    </span>
                  </div>
                  <h3>
                    {poolReferenceStatus === 'loading'
                      ? 'Checking provider quotes…'
                      : poolReferenceQuote && tokenA.info && tokenB.info
                        ? `1 ${tokenA.info.symbol} ≈ ${formatUnits(poolReferenceQuote.amountOut, tokenB.info.decimals)} ${tokenB.info.symbol} via ${poolReferenceQuote.provider}`
                        : 'No executable reference quote'}
                  </h3>
                  <p>Provider quotes are offchain and informational; they do not set or update the pool price. The opening ratio comes from the two seed deposits. New or unsupported token pairs may have no provider quote.</p>
                </section>
                <section className="pool-reference-block">
                  <div className="aggregator-step-heading route-step-heading">
                    <span className="aggregator-step-index">03</span>
                    <div><h3>Routes included automatically</h3><p>Every created pool is eligible for internal, KyberSwap, and Matcha routing.</p></div>
                  </div>
                  <div className="pool-route-options" role="list" data-testid="status-pool-default-routes">
                    <div className={`pool-route-option ${contractsConfigured ? '' : 'is-unavailable'}`} role="listitem">
                      <span><strong>Nullpools pool</strong><small>{contractsConfigured ? 'Included by default' : 'Requires verified protocol contracts'}</small></span>
                    </div>
                    <div className={`pool-route-option ${availablePoolRoutes.kyberSwap ? '' : 'is-unavailable'}`} role="listitem">
                      <span><strong>KyberSwap</strong><small>{availablePoolRoutes.kyberSwap ? 'Default route · router configured' : 'Default route · router not configured onchain'}</small></span>
                    </div>
                    <div className={`pool-route-option ${availablePoolRoutes.matcha ? '' : 'is-unavailable'}`} role="listitem">
                      <span><strong>Matcha</strong><small>{availablePoolRoutes.matcha ? 'Default route · router configured' : 'Default route · router not configured onchain'}</small></span>
                    </div>
                  </div>
                  <p className="form-hint">Routes are inherited automatically; execution still requires a verified provider router and a valid quote for the token pair.</p>
                </section>
              </div>
              <aside className="pool-review">
                <span className="aggregator-eyebrow">CONFIGURATION REVIEW</span>
                <h3>Pool setup</h3>
                <div className="pool-review-pair">
                  <span>{tokenA.info?.symbol ?? 'Token A'}</span>
                  <span>/</span>
                  <span>{tokenB.info?.symbol ?? 'Token B'}</span>
                </div>
                <div className="pool-review-line"><span>Token A deposit</span><strong>{liquidityA || '—'}</strong></div>
                <div className="pool-review-line"><span>Token B deposit</span><strong>{liquidityB || '—'}</strong></div>
                <div className="pool-review-line"><span>Deposit ratio</span><strong>{impliedDepositRatio}</strong></div>
                <div className="pool-review-line"><span>Opening price</span><strong>Deposit-implied</strong></div>
                <div className="creation-fee"><span><b>Creation fee</b><small>Plus wallet-estimated gas.</small></span><strong>0.001 ETH</strong></div>
                <button
                  type="button"
                  className="exchange-button pool-create-action"
                  onClick={() => !wallet.isConnected ? void openWalletModal() : void preflightPoolCreation()}
                  disabled={transactionPending || (wallet.isConnected && !contractsConfigured)}
                  data-testid="button-check-aggregator-setup"
                >
                  {transactionPending ? 'Creating pool…' : !wallet.isConnected ? 'Connect wallet' : !contractsConfigured ? 'Creation unavailable' : 'Create pool'}
                </button>
                <p className="pool-review-note">Pool creation is a wallet-signed transaction. It initializes the deposit-implied price; the pool remains inactive until liquidity is added and confirmed.</p>
              </aside>
            </div>
            {txMessage && <div className={`notice ${txStatus === 'error' ? 'notice-warning' : 'notice-neutral'}`} role={txStatus === 'error' ? 'alert' : 'status'} data-testid="status-pool-transaction">{txMessage}</div>}
            {txHash && <a className="form-hint" href={`https://robinhoodchain.blockscout.com/tx/${txHash}`} target="_blank" rel="noreferrer">View transaction receipt</a>}
            {poolRegistrationMessage && <p className="form-hint" role="status" data-testid="status-pool-representation-registration">{poolRegistrationMessage}</p>}
            {createdPool && (
              <div className="quote-result" data-testid="status-created-pool">
                <div className="quote-title"><span>Pool status</span><span>{createdPool.active ? 'ACTIVE' : createdPool.liquidity > 0n ? 'LIQUIDITY ADDED' : 'INACTIVE'}</span></div>
                <div className="contract-line"><span>Pool ID</span><strong>{createdPool.poolId.slice(0, 12)}…{createdPool.poolId.slice(-8)}</strong></div>
                <div className="contract-line"><span>Current liquidity</span><strong>{createdPool.liquidity.toString()}</strong></div>
                {poolAssetRegistrations[createdPool.poolId]?.assets.map((asset) => (
                  <div className="contract-line" key={asset.assetId}>
                    <span>{asset.symbol} representation</span>
                    <strong>{asset.status === 'confirmed' ? asset.representationAddress : asset.status.replaceAll('_', ' ')}</strong>
                  </div>
                ))}
                {poolCreationTransactionHash && poolAssetRegistrations[createdPool.poolId]?.assets.some(
                  (asset) => asset.status === 'not_started' || asset.status === 'failed',
                ) && (
                  <button
                    type="button"
                    className="exchange-button exchange-button-muted quote-button"
                    onClick={() => void startPoolAssetRegistration(createdPool.poolId, poolCreationTransactionHash)}
                    disabled={poolRegistrationSubmitting}
                    data-testid="button-retry-pool-asset-registration"
                  >{poolRegistrationSubmitting ? 'Checking registration…' : 'Retry token registration'}</button>
                )}
                <p className="quote-disclaimer">The market is not routable until the factory confirms live liquidity. Unused token amounts remain in your wallet.</p>
                {createdPool.liquidity === 0n && !createdPool.active && (
                  <div className="pool-add-liquidity">
                    <h3>Add liquidity</h3>
                    <div className="pool-inputs">
                      <div className="field-group"><label htmlFor="liquidity-a">Token A amount</label><input id="liquidity-a" type="number" min="0" step="any" placeholder="0.00" value={liquidityA} onChange={(event) => setLiquidityA(event.target.value)} data-testid="input-initial-liquidity-a" /><BalanceActions balance={tokenABalance} decimals={tokenA.info?.decimals ?? 18} loading={balanceLoading} onSet={setLiquidityA} testId="button-liquidity-a-balance" /></div>
                      <div className="field-group"><label htmlFor="liquidity-b">Token B amount</label><input id="liquidity-b" type="number" min="0" step="any" placeholder="0.00" value={liquidityB} onChange={(event) => setLiquidityB(event.target.value)} data-testid="input-initial-liquidity-b" /><BalanceActions balance={tokenBBalance} decimals={tokenB.info?.decimals ?? 18} loading={balanceLoading} onSet={setLiquidityB} testId="button-liquidity-b-balance" /></div>
                    </div>
                    <button type="button" className="exchange-button quote-button" onClick={() => void addInitialLiquidity()} disabled={!canAddLiquidity || transactionPending} data-testid="button-add-initial-liquidity">
                      Add liquidity
                    </button>
                  </div>
                )}
                {createdPool.liquidity > 0n && !createdPool.active && (
                  <button type="button" className="exchange-button quote-button" onClick={() => void activateCreatedPool()} disabled={!walletReady || createdPool.creator.toLowerCase() !== wallet.address?.toLowerCase() || transactionPending} data-testid="button-activate-pool">
                    Activate market
                  </button>
                )}
                {createdPool.active && <p className="form-hint">The pool is active and can be quoted from the Trade tab.</p>}
                <button
                  type="button"
                  className="exchange-button exchange-button-muted quote-button"
                  onClick={() => {
                    setCreatedPool(null);
                    setPoolCreationTransactionHash(null);
                    setTxStatus('idle');
                    setTxMessage('');
                  }}
                  data-testid="button-clear-pool-selection"
                >Clear selection / start another pool</button>
              </div>
            )}
          </div>
          <div className="my-pools-content" hidden={createPoolView !== 'my-pools'}>
          <div className="feature-tabs" role="tablist" aria-label="My Pools sections">
            <button type="button" role="tab" aria-selected={myPoolsView === 'pools'} onClick={() => selectMyPoolsView('pools')}>Pools</button>
            <button type="button" role="tab" aria-selected={myPoolsView === 'activity'} onClick={() => selectMyPoolsView('activity')}>Activity</button>
            <button type="button" role="tab" aria-selected={myPoolsView === 'creator-vault'} onClick={() => selectMyPoolsView('creator-vault')}>Creator Vault</button>
          </div>
          <section className="pool-recovery" aria-labelledby="pool-recovery-title" hidden={myPoolsView !== 'pools'}>
            <div className="pool-recovery-heading">
              <div>
                <h3 id="pool-recovery-title">Your pools</h3>
                <p className="form-hint">Pool records read from the connected wallet’s onchain registry.</p>
              </div>
              <button
                type="button"
                className="exchange-button exchange-button-muted"
                onClick={() => wallet.address && void refreshRecoverablePools(wallet.address)}
                disabled={!walletReady || !contractsConfigured || poolRecoveryLoading}
                data-testid="button-refresh-pools"
              >{poolRecoveryLoading ? 'Reading chain…' : 'Refresh'}</button>
            </div>
            {!walletReady && <p className="form-hint">Connect the wallet that created a pool to recover its setup.</p>}
            {poolRecoveryLoading && <div className="pool-recovery-loading" role="status">Reading registered pools…</div>}
            {poolRecoveryMessage && <p className="form-hint" role="status" data-testid="status-pool-recovery">{poolRecoveryMessage}</p>}
            {recoverablePools.length > 0 && (
              <div className="pool-recovery-list" data-testid="list-recoverable-pools">
                {recoverablePools.map((recovered) => {
                  const registrations = poolAssetRegistrations[recovered.pool.poolId];
                  const registrationFor = (assetId: string) => registrations?.assets.find(
                    (asset) => asset.assetId.toLowerCase() === assetId.toLowerCase(),
                  );
                  const tokenARegistration = registrationFor(recovered.market.assetId0);
                  const tokenBRegistration = registrationFor(recovered.market.assetId1);
                  return (
                    <article className="pool-recovery-item" key={recovered.pool.poolId} data-testid={`pool-record-${recovered.pool.poolId.slice(2, 10)}`}>
                      <div className="pool-recovery-pair">
                        <strong>{recovered.market.currency0.slice(0, 8)}… / {recovered.market.currency1.slice(0, 8)}…</strong>
                        <span className={recovered.pool.active ? 'pool-status is-active' : 'pool-status'}>{recovered.pool.active ? 'ACTIVE' : 'INACTIVE'}</span>
                      </div>
                      <div className="pool-recovery-data"><span>Pool ID</span><code>{recovered.pool.poolId.slice(0, 12)}…{recovered.pool.poolId.slice(-8)}</code></div>
                      <div className="pool-recovery-data"><span>Liquidity</span><strong>{recovered.pool.liquidity.toString()}</strong></div>
                      <div className="pool-representation-status">
                        <span>{tokenARegistration ? `${tokenARegistration.symbol} representation · ${tokenARegistration.status.replaceAll('_', ' ')}` : 'Representation status not verified'}</span>
                        <span>{tokenBRegistration ? `${tokenBRegistration.symbol} representation · ${tokenBRegistration.status.replaceAll('_', ' ')}` : 'Representation status not verified'}</span>
                      </div>
                      <button
                        type="button"
                        className="exchange-button exchange-button-muted pool-recover-action"
                        onClick={() => selectRecoverablePool(recovered)}
                        aria-pressed={createdPool?.poolId === recovered.pool.poolId}
                        data-testid={`button-recover-pool-${recovered.pool.poolId.slice(2, 10)}`}
                      >Recover</button>
                    </article>
                  );
                })}
              </div>
            )}
            {!poolRecoveryLoading && !poolRecoveryMessage && recoverablePools.length === 0 && walletReady && (
              <p className="pool-recovery-empty">No registered pools were found for this wallet.</p>
            )}
          </section>
          <ExchangeHistoryPanel
            walletAddress={wallet.address}
            scope="pool"
            active={activeTab === 'create-pool' && createPoolView === 'my-pools' && myPoolsView === 'activity'}
          />
          <CreatorVaultPanel
            wallet={wallet}
            active={activeTab === 'create-pool' && createPoolView === 'my-pools' && myPoolsView === 'creator-vault'}
            hidden={myPoolsView !== 'creator-vault'}
          />
          </div>
        </section>

        <ExchangeMigrationPanels
          activeTab={activeTab === 'unshield' || activeTab === 'shielded-notes' ? activeTab : 'hidden'}
          shieldView={shieldView}
          unshieldView={unshieldView}
          onShieldViewChange={selectShieldView}
          onUnshieldViewChange={selectUnshieldView}
          walletAddress={wallet.address}
          walletReady={walletReady}
          privacyAccountStatus={privacyAccountGateStatus}
          onOpenAccount={() => setActiveTab('my-account')}
        />

        <section
          className="privacy-grid privacy-grid-single"
          id="my-account"
          role="tabpanel"
          aria-labelledby="exchange-tab-my-account"
          tabIndex={0}
          hidden={activeTab !== 'my-account'}
        >
          {projectId
          ? <ExchangeAccountPanel
            wallet={wallet}
            onAuthenticate={authorizePrivacyIdentity}
            onSessionChange={() => setPrivacyAccountCheckNonce((current) => current + 1)}
          />
            : (
              <section className="account-panel" aria-labelledby="account-title">
                <header className="account-heading">
                  <div>
                    <h1 id="account-title">My Account</h1>
                    <p>Manage your wallet and privacy account.</p>
                  </div>
                </header>
                <p className="account-inline-message" role="status" data-testid="status-account-reown">
                  Wallet connection is temporarily unavailable. Please try again later.
                </p>
              </section>
            )}
        </section>

        <footer className="exchange-footer">
          <a href="/" data-testid="link-back-home">← Nullpools overview</a>
          <p>Robinhood Chain · community pools</p>
        </footer>
      </div>
    </main>
  );
}

export default ExchangePage;
