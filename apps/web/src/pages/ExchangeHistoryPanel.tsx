import { useCallback, useEffect, useState } from 'react';
import {
  parseEventLogs,
  type Abi,
  type Address,
  type Log,
} from 'viem';
import {
  factoryAbi,
  feeDistributorAbi,
  NATIVE_CURRENCY_ADDRESS,
  crossChainVaultAbi,
  protocolAddresses,
  publicClient,
  registryAbi,
  routerAbi,
} from '../lib/nullpoolsProtocol';
import LayerZeroStatus from './LayerZeroStatus';

type Activity = {
  hash: `0x${string}`;
  blockNumber: bigint;
  events: {
    scope: 'trade' | 'pool' | 'shield' | 'unshield' | 'creator';
    action: string;
    detail: string;
  }[];
  hasLayerZeroMessage: boolean;
};

type DecodedLog = {
  eventName: string;
  args: Record<string, unknown>;
  transactionHash: `0x${string}`;
  blockNumber: bigint;
};

const activityCache = new Map<string, { activities: Activity[]; cachedAt: number }>();

function addressLabel(value: unknown): string {
  if (typeof value !== 'string') return 'asset';
  if (value.toLowerCase() === NATIVE_CURRENCY_ADDRESS.toLowerCase()) return 'ETH';
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function isWallet(value: unknown, wallet: Address): boolean {
  return typeof value === 'string' && value.toLowerCase() === wallet.toLowerCase();
}

async function fetchEvents(address: Address, abi: Abi, fromBlock: bigint, toBlock: bigint): Promise<DecodedLog[]> {
  const chunkSize = 9_000n;
  const results: DecodedLog[] = [];
  for (let start = fromBlock; start <= toBlock; start += chunkSize) {
    const end = start + chunkSize - 1n < toBlock ? start + chunkSize - 1n : toBlock;
    const logs: Log[] = await publicClient.getLogs({ address, fromBlock: start, toBlock: end });
    const events = parseEventLogs({ abi, logs, strict: false });
    for (const item of events) {
      if (!item.transactionHash || item.blockNumber === null) continue;
      results.push({
        eventName: item.eventName,
        args: item.args as Record<string, unknown>,
        transactionHash: item.transactionHash,
        blockNumber: item.blockNumber,
      });
    }
  }
  return results;
}

export default function ExchangeHistoryPanel({
  walletAddress,
  active,
  scope,
}: {
  walletAddress?: Address;
  active: boolean;
  scope: 'trade' | 'pool' | 'shield' | 'unshield' | 'creator';
}) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const title = {
    trade: 'Trade activity',
    pool: 'Pool activity',
    shield: 'Shield activity',
    unshield: 'Unshield activity',
    creator: 'Creator Vault activity',
  }[scope];

  useEffect(() => {
    setActivities([]);
    setError('');
    setLoaded(false);
  }, [walletAddress]);

  const refresh = useCallback(async (force = false) => {
    if ((scope === 'shield' || scope === 'unshield') && !protocolAddresses.crossChainVault) {
      setActivities([]);
      setError('Shield and Unshield history needs the deployed Robinhood cross-chain vault address configured first.');
      setLoaded(true);
      return;
    }
    if (!walletAddress) {
      setActivities([]);
      setError('Connect a wallet to load its confirmed protocol activity.');
      setLoaded(true);
      return;
    }
    const cacheKey = [
      walletAddress.toLowerCase(),
      scope,
      protocolAddresses.crossChainVault?.toLowerCase() ?? 'no-vault',
      protocolAddresses.crossChainVaultDeploymentBlock,
    ].join(':');
    const cached = activityCache.get(cacheKey);
    if (!force && cached && Date.now() - cached.cachedAt < 30_000) {
      setActivities(cached.activities);
      setError('');
      setLoaded(true);
      return;
    }
    const protocolContracts: { address: Address | undefined; abi: Abi; fromBlock: number }[] = [
      { address: protocolAddresses.factory, abi: factoryAbi, fromBlock: protocolAddresses.deploymentBlock },
      { address: protocolAddresses.router, abi: routerAbi, fromBlock: protocolAddresses.deploymentBlock },
      { address: protocolAddresses.registry, abi: registryAbi, fromBlock: protocolAddresses.deploymentBlock },
      { address: protocolAddresses.feeDistributor, abi: feeDistributorAbi, fromBlock: protocolAddresses.deploymentBlock },
    ];
    const crossChainContract = {
      address: protocolAddresses.crossChainVault,
      abi: crossChainVaultAbi as Abi,
      fromBlock: protocolAddresses.crossChainVaultDeploymentBlock,
    };
    const contracts = scope === 'shield' || scope === 'unshield'
      ? [crossChainContract]
      : scope === 'trade' && protocolAddresses.crossChainVault
        ? [...protocolContracts, crossChainContract]
        : protocolContracts;
    const configuredContracts = contracts.filter(
      (contract): contract is { address: Address; abi: Abi; fromBlock: number } => Boolean(contract.address),
    );
    if (configuredContracts.length === 0) {
      setActivities([]);
      setError('Contract addresses are not configured for transaction history.');
      setLoaded(true);
      return;
    }
    if (configuredContracts.some((contract) => (
      !Number.isSafeInteger(contract.fromBlock) || contract.fromBlock <= 0
    ))) {
      setActivities([]);
      setError('Set the deployment block for each configured contract to scan its complete history.');
      setLoaded(true);
      return;
    }

    setBusy(true);
    setError('');
    try {
      const toBlock = await publicClient.getBlockNumber();
      const logsByContract = await Promise.all(configuredContracts.map(({ address, abi, fromBlock }) => (
        fetchEvents(address, abi, BigInt(fromBlock), toBlock)
      )));
      const allLogs = logsByContract.flat();
      const depositLogs = allLogs.filter((log) => log.eventName === 'DepositSent');
      const depositSenders = new Map<string, Address>();
      await Promise.all(Array.from(new Set(depositLogs.map((log) => log.transactionHash.toLowerCase()))).map(
        async (hash) => {
          try {
            const transaction = await publicClient.getTransaction({ hash: hash as `0x${string}` });
            depositSenders.set(hash, transaction.from);
          } catch {
            throw new Error('A Shield deposit sender could not be verified from Robinhood Chain.');
          }
        },
      ));
      const poolIds = new Set<string>();
      for (const log of allLogs) {
        if (log.eventName === 'PoolInitialized' || log.eventName === 'MarketRegistered') {
          if (isWallet(log.args.creator, walletAddress) && typeof log.args.poolId === 'string') {
            poolIds.add(log.args.poolId.toLowerCase());
          }
        }
      }
      const byTransaction = new Map<string, Activity>();

      const add = (
        scope: Activity['events'][number]['scope'],
        log: DecodedLog,
        action: string,
        detail: string,
      ) => {
        const hash = log.transactionHash.toLowerCase();
        const existing = byTransaction.get(hash) ?? {
          hash: log.transactionHash,
          blockNumber: log.blockNumber,
          events: [],
          hasLayerZeroMessage: false,
        };
        if (!existing.events.some((event) => (
          event.scope === scope && event.action === action && event.detail === detail
        ))) existing.events.push({ scope, action, detail });
        if (scope === 'shield' || scope === 'unshield') existing.hasLayerZeroMessage = true;
        if (log.blockNumber > existing.blockNumber) existing.blockNumber = log.blockNumber;
        byTransaction.set(hash, existing);
      };

      for (const log of allLogs) {
        const args = log.args;
        switch (log.eventName) {
          case 'PoolInitialized':
            if (isWallet(args.creator, walletAddress)) {
              add('pool', log, 'Pool created', `Pool ${String(args.poolId).slice(0, 12)}…`);
            }
            break;
          case 'MarketRegistered':
            if (isWallet(args.creator, walletAddress)) {
              add('pool', log, 'Market registered', `Pool ${String(args.poolId).slice(0, 12)}…`);
            }
            break;
          case 'MarketActivated':
            if (typeof args.poolId === 'string' && poolIds.has(args.poolId.toLowerCase())) {
              add('pool', log, 'Pool activated', `Pool ${args.poolId.slice(0, 12)}…`);
            }
            break;
          case 'SwapExecuted':
            if (isWallet(args.payer, walletAddress)) {
              add(
                'trade',
                log,
                'Robinhood swap execution · private settlement unverified',
                `${String(args.amountIn)} ${addressLabel(args.inputCurrency)} → ${String(args.amountOut)} ${addressLabel(args.outputCurrency)}`,
              );
            }
            break;
          case 'CreatorClaimed':
            if (isWallet(args.creator, walletAddress)) {
              add('creator', log, 'Creator fee claimed', `${String(args.amount)} ${addressLabel(args.currency)} to ${addressLabel(args.recipient)}`);
            }
            break;
          case 'DepositSent':
            if (depositSenders.get(log.transactionHash.toLowerCase())?.toLowerCase() === walletAddress.toLowerCase()) {
              add(
                'shield',
                log,
                'Robinhood vault deposit message sent — STRK20 credit unverified',
                `${String(args.amount)} base units of ${String(args.assetId).slice(0, 12)}…`,
              );
            }
            break;
          case 'AssetReleased':
            if (isWallet(args.recipient, walletAddress)) {
              add(
                'unshield',
                log,
                'Robinhood asset released — STRK20 spend not independently verified',
                `${String(args.amount)} base units of ${String(args.assetId).slice(0, 12)}…`,
              );
            }
            break;
          default:
            break;
        }
      }
      const result = Array.from(byTransaction.values()).sort((a, b) => (
        a.blockNumber > b.blockNumber ? -1 : a.blockNumber < b.blockNumber ? 1 : 0
      ));
      activityCache.set(cacheKey, { activities: result, cachedAt: Date.now() });
      setActivities(result);
      setLoaded(true);
    } catch (cause) {
      setActivities([]);
      setError(cause instanceof Error ? cause.message : 'Onchain transaction history could not be loaded.');
      setLoaded(true);
    } finally {
      setBusy(false);
    }
  }, [walletAddress, scope]);

  useEffect(() => {
    if (active && !loaded) void refresh();
  }, [active, loaded, refresh]);

  const scopedActivities = activities.flatMap((activity) => {
    const events = activity.events.filter((event) => event.scope === scope);
    return events.length > 0 ? [{ ...activity, events }] : [];
  });

  return (
    <section className="additional-panel activity-panel" id={`activity-${scope}`} aria-label={title} tabIndex={0} hidden={!active}>
      <div className="additional-heading">
        <div><h2>{title}</h2></div>
        <button type="button" className="exchange-button exchange-button-muted" onClick={() => void refresh(true)} disabled={busy} data-testid="button-refresh-history">
          {busy ? 'Reading chain…' : 'Refresh'}
        </button>
      </div>
      <p className="form-hint">LayerZero Scan shows message transport and delivery states only. It does not prove Starknet settlement or STRK20 private-note credit.</p>
      {error && <div className="notice notice-warning" role="alert" data-testid="status-history-error">{error}</div>}
      {!error && scopedActivities.length === 0 && loaded && !busy && (
        <div className="notice notice-neutral" role="status" data-testid="empty-history">No matching confirmed activity was found in the configured contract logs.</div>
      )}
      {scopedActivities.length > 0 && (
        <div className="history-list" data-testid="list-transaction-history">
           {scopedActivities.map((activity, index) => (
            <article className="history-row" key={activity.hash}>
              <div>
                <strong>{activity.events.map((event) => event.action).join(' · ')}</strong>
                <span>Block {activity.blockNumber.toString()}</span>
                {activity.events.map((event) => <small key={`${event.scope}-${event.action}-${event.detail}`}>{event.detail}</small>)}
                 {activity.hasLayerZeroMessage && index < 15 && (
                   <LayerZeroStatus transactionHash={activity.hash} />
                 )}
              </div>
              <a href={`https://robinhoodchain.blockscout.com/tx/${activity.hash}`} target="_blank" rel="noreferrer">
                {activity.hash.slice(0, 10)}…{activity.hash.slice(-8)}
              </a>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
