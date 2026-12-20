import { AppKitProvider, useAppKit, useAppKitAccount, useAppKitEvents, useAppKitNetwork, useAppKitProvider } from '@reown/appkit/react';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { useEffect, useMemo, useState } from 'react';
import type { Address, EIP1193Provider } from 'viem';
import { activeEvmChains, appKitNetworkFor, connectStartChain } from '../lib/evmChains';
import AppShell from './app/AppShell';
import ConnectFailedNotice from './app/ConnectFailedNotice';
import type { WalletLink } from './app/data';

const projectId = import.meta.env.VITE_REOWN_PROJECT_ID as string | undefined;
// The ethers adapter is what makes browser-extension and in-app-browser wallets (EIP-6963) show up and connect directly.
const adapters = [new EthersAdapter()];
const networks = activeEvmChains.map(appKitNetworkFor);
const startNetwork = appKitNetworkFor(connectStartChain(activeEvmChains));

function ConnectedApp() {
  const { open } = useAppKit();
  const account = useAppKitAccount({ namespace: 'eip155' });
  const network = useAppKitNetwork();
  const { walletProvider } = useAppKitProvider<EIP1193Provider>('eip155');
  const latest = useAppKitEvents();
  const [connectFailed, setConnectFailed] = useState(false);
  useEffect(() => {
    const name = latest?.data?.event;
    if (name === 'CONNECT_ERROR') setConnectFailed(true);
    if (name === 'CONNECT_SUCCESS') setConnectFailed(false);
  }, [latest]);
  useEffect(() => { if (account.isConnected) setConnectFailed(false); }, [account.isConnected]);
  const link = useMemo<WalletLink>(() => ({
    address: account.isConnected ? (account.address as Address | undefined) : undefined,
    provider: walletProvider,
    chainId: typeof network.chainId === 'number' ? network.chainId : Number(network.chainId),
    connect: () => void open({ view: 'AllWallets' }),
    switchChain: async (id) => {
      const target = networks.find((n) => n.id === id);
      if (target) await network.switchNetwork(target as never);
    },
  }), [account.isConnected, account.address, walletProvider, network, open]);
  return (
    <>
      <AppShell link={link} />
      {connectFailed && <ConnectFailedNotice onClose={() => setConnectFailed(false)} />}
    </>
  );
}

const noWallet: WalletLink = {
  connect: () => window.alert('Wallet connection is not configured on this deployment yet.'),
  switchChain: async () => { throw new Error('Connect a wallet first.'); },
};

export default function AppRoute() {
  if (!projectId) return <AppShell link={noWallet} />;
  return (
    <AppKitProvider
      projectId={projectId}
      adapters={adapters}
      networks={networks as never}
      defaultNetwork={networks.find((n) => n.id === startNetwork.id) as never}
      metadata={{ name: 'Nullpools', description: 'Shadow pools with post-quantum accounts', url: window.location.origin, icons: [] }}
      features={{ analytics: false, email: false, socials: false, onramp: false, swaps: false }}
      allWallets="SHOW"
      themeMode="dark"
    >
      <ConnectedApp />
    </AppKitProvider>
  );
}
