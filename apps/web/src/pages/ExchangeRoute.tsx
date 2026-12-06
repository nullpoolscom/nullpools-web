import { AppKitProvider } from '@reown/appkit/react';
import { robinhoodAppKitNetwork } from '../lib/nullpoolsProtocol';
import ExchangePage from './ExchangePage';

const projectId = import.meta.env.VITE_REOWN_PROJECT_ID;

export default function ExchangeRoute() {
  if (!projectId) return <ExchangePage />;

  return (
    <AppKitProvider
      projectId={projectId}
      networks={[robinhoodAppKitNetwork]}
      defaultNetwork={robinhoodAppKitNetwork}
      metadata={{
        name: 'Nullpools',
        description: 'Nullpools permissionless market exchange',
        url: window.location.origin,
        icons: [],
      }}
      features={{ analytics: false }}
      themeMode="dark"
    >
      <ExchangePage />
    </AppKitProvider>
  );
}
