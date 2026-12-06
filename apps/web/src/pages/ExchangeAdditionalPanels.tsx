import { useCallback, useEffect, useState } from 'react';
import {
  formatUnits,
  type Address,
  type WalletClient,
} from 'viem';
import {
  feeDistributorAbi,
  protocolAddresses,
  publicClient,
  registryAbi,
  type MarketRecord,
} from '../lib/nullpoolsProtocol';
import ExchangeHistoryPanel from './ExchangeHistoryPanel';

type TokenInfo = { symbol: string; name: string; decimals: number };

type ActiveWallet = {
  address?: Address;
  chainId?: number;
  client?: WalletClient;
  isConnected: boolean;
};

const erc20MetadataAbi = [
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
] as const;

const NATIVE_CURRENCY = '0x0000000000000000000000000000000000000000';

async function readToken(address: Address): Promise<TokenInfo> {
  if (address.toLowerCase() === NATIVE_CURRENCY) {
    return { symbol: 'ETH', name: 'Ether', decimals: 18 };
  }
  try {
    const [symbol, name, decimals] = await Promise.all([
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'symbol' }),
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'name' }),
      publicClient.readContract({ address, abi: erc20MetadataAbi, functionName: 'decimals' }),
    ]);
    if (!symbol.trim() || !name.trim()) throw new Error('The token returned empty metadata.');
    return { symbol, name, decimals: Number(decimals) };
  } catch (cause) {
    const reason = cause instanceof Error ? ` ${cause.message}` : '';
    throw new Error(`Could not read valid token metadata for ${address}.${reason}`);
  }
}

type CreatorFee = {
  poolId: `0x${string}`;
  currency: Address;
  token: TokenInfo;
  amount: bigint;
};

export function CreatorVaultPanel({ wallet, active, hidden }: { wallet: ActiveWallet; active: boolean; hidden: boolean }) {
  const [fees, setFees] = useState<CreatorFee[]>([]);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState<string>();
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<'balances' | 'history'>('balances');
  const walletReady = wallet.isConnected && Boolean(wallet.address && wallet.client) && wallet.chainId === 4663;

  const refresh = useCallback(async () => {
    if (!wallet.address) {
      setFees([]);
      setMessage('Connect the creator wallet to read its onchain fee balances.');
      setLoaded(true);
      return;
    }
    if (!protocolAddresses.registry || !protocolAddresses.feeDistributor) {
      setFees([]);
      setMessage('Creator Vault reads and claims are unavailable until the market registry and fee distributor addresses are configured.');
      setLoaded(true);
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const count = await publicClient.readContract({
        address: protocolAddresses.registry,
        abi: registryAbi,
        functionName: 'marketCount',
      });
      if (count > 2_000n) throw new Error('The registry is too large for direct browser vault loading.');
      const ids: `0x${string}`[] = [];
      for (let offset = 0n; offset < count; offset += 100n) {
        const limit = count - offset > 100n ? 100n : count - offset;
        ids.push(...await publicClient.readContract({
          address: protocolAddresses.registry,
          abi: registryAbi,
          functionName: 'getPoolIds',
          args: [offset, limit],
        }));
      }
      const owned: { poolId: `0x${string}`; market: MarketRecord }[] = [];
      for (let offset = 0; offset < ids.length; offset += 20) {
        const page = ids.slice(offset, offset + 20);
        const markets = await Promise.all(page.map((poolId) => publicClient.readContract({
          address: protocolAddresses.registry!,
          abi: registryAbi,
          functionName: 'getMarket',
          args: [poolId],
        })));
        markets.forEach((market, index) => {
          if (market.creator.toLowerCase() === wallet.address!.toLowerCase()) owned.push({ poolId: page[index], market });
        });
      }
      const currencies = new Map<string, Address>();
      owned.forEach(({ market }) => {
        currencies.set(market.currency0.toLowerCase(), market.currency0);
        currencies.set(market.currency1.toLowerCase(), market.currency1);
      });
      const tokenEntries = await Promise.all([...currencies].map(async ([key, address]) => [key, await readToken(address)] as const));
      const tokens = new Map(tokenEntries);
      const balances = await Promise.all(owned.flatMap(({ poolId, market }) => [market.currency0, market.currency1].map(async (currency) => ({
        poolId,
        currency,
        token: tokens.get(currency.toLowerCase())!,
        amount: await publicClient.readContract({
          address: protocolAddresses.feeDistributor!,
          abi: feeDistributorAbi,
          functionName: 'creatorAccrued',
          args: [poolId, currency, wallet.address!],
        }),
      }))));
      const nonzero = balances.filter((fee) => fee.amount > 0n);
      setFees(nonzero);
      if (nonzero.length === 0) setMessage('No claimable creator fees were found for this wallet.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read creator fee balances.');
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [wallet.address]);

  useEffect(() => {
    setFees([]);
    setMessage('');
    setLoaded(false);
  }, [wallet.address]);

  useEffect(() => {
    if (active && !loaded) void refresh();
  }, [active, loaded, refresh]);

  async function claim(fee: CreatorFee) {
    if (!walletReady || !wallet.address || !wallet.client || !protocolAddresses.feeDistributor) {
      setMessage('Connect the creator wallet to Robinhood Chain (4663) before claiming.');
      return;
    }
    const key = `${fee.poolId}:${fee.currency}`;
    setClaiming(key);
    setMessage('Simulating the pool-specific creator claim before requesting a wallet signature.');
    try {
      const simulation = await publicClient.simulateContract({
        address: protocolAddresses.feeDistributor,
        abi: feeDistributorAbi,
        functionName: 'claimCreator',
        args: [fee.poolId, fee.currency, wallet.address],
        account: wallet.address,
      });
      const hash = await wallet.client.writeContract(simulation.request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new Error(`Claim transaction ${hash} reverted.`);
      setMessage(`Creator fee claim confirmed: ${hash}`);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Creator fee claim failed.');
    } finally {
      setClaiming(undefined);
    }
  }

  return (
    <section className="additional-panel" id="creator-vault" aria-label="Creator Vault" tabIndex={0} hidden={hidden}>
      <div className="feature-tabs" role="tablist" aria-label="Creator Vault sections">
        <button type="button" role="tab" aria-selected={view === 'balances'} onClick={() => setView('balances')}>Claimable fees</button>
        <button type="button" role="tab" aria-selected={view === 'history'} onClick={() => setView('history')}>History</button>
      </div>
      <div hidden={view !== 'balances'}>
        <div className="additional-heading">
          <div><h2>Creator Vault</h2></div>
          <button className="exchange-button exchange-button-muted" type="button" onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Reading chain…' : 'Refresh balances'}
          </button>
        </div>
        {message && <div className="notice notice-neutral" role="status">{message}</div>}
        {fees.length > 0 && (
          <div className="creator-fee-list">
            {fees.map((fee) => {
              const key = `${fee.poolId}:${fee.currency}`;
              return (
                <article className="creator-fee-row" key={key}>
                  <div>
                    <strong>{formatUnits(fee.amount, fee.token.decimals)} {fee.token.symbol}</strong>
                    <span>{fee.currency} · Pool {fee.poolId.slice(0, 12)}…{fee.poolId.slice(-8)}</span>
                  </div>
                  <button
                    type="button"
                    className="exchange-button exchange-button-muted"
                    disabled={!walletReady || Boolean(claiming)}
                    onClick={() => void claim(fee)}
                  >
                    {claiming === key ? 'Claiming…' : 'Claim'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
        <p className="form-hint">Balances are read from the fee distributor for this connected creator, pool, and token. A claim changes onchain state and requires a wallet signature.</p>
      </div>
      <ExchangeHistoryPanel
        walletAddress={wallet.address}
        scope="creator"
        active={active && view === 'history'}
      />
    </section>
  );
}
