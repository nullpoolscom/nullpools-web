import { AppKitProvider, useAppKit, useAppKitAccount, useAppKitNetwork, useAppKitProvider } from '@reown/appkit/react';
import { useMemo } from 'react';
import type { Address, EIP1193Provider } from 'viem';
import { activeEvmChains, appKitNetworkFor } from '../lib/evmChains';
import Exchange from './exchange/Exchange';
import type { WalletLink } from './exchange/data';

const projectId = import.meta.env.VITE_REOWN_PROJECT_ID as string | undefined;
const networks = activeEvmChains.map(appKitNetworkFor);

function ConnectedExchange() {
  const { open } = useAppKit();
  const account = useAppKitAccount({ namespace: 'eip155' });
  const network = useAppKitNetwork();
  const { walletProvider } = useAppKitProvider<EIP1193Provider>('eip155');
  const link = useMemo<WalletLink>(() => ({
    address: account.isConnected ? (account.address as Address | undefined) : undefined,
    provider: walletProvider,
    chainId: typeof network.chainId === 'number' ? network.chainId : Number(network.chainId),
    connect: () => void open(),
    switchChain: async (id) => {
      const target = networks.find((n) => n.id === id);
      if (target) await network.switchNetwork(target as never);
    },
  }), [account.isConnected, account.address, walletProvider, network, open]);
  return <Exchange link={link} />;
}

const noWallet: WalletLink = {
  connect: () => window.alert('Wallet connection is not configured on this deployment yet.'),
  switchChain: async () => { throw new Error('Connect a wallet first.'); },
};

export default function ExchangeRoute() {
  if (!projectId) return <Exchange link={noWallet} />;
  return (
    <AppKitProvider
      projectId={projectId}
      networks={networks as never}
      defaultNetwork={networks[0] as never}
      metadata={{ name: 'Nullpools', description: 'Shadow markets with post-quantum accounts', url: window.location.origin, icons: [] }}
      features={{ analytics: false }}
      themeMode="dark"
    >
      <ConnectedExchange />
    </AppKitProvider>
  );
}
