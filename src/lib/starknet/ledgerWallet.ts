import { createStore } from '@starknet-io/get-starknet-discovery';
import type { WalletWithStarknetFeatures } from '@starknet-io/get-starknet-wallet-standard/features';
import { WalletAccountV6, walletV6 } from 'starknet';
import { useCallback, useEffect, useState } from 'react';
import { starknetLedger } from '../evmChains';

const MAINNET = 0x534e5f4d41494en; // SN_MAIN
const store = createStore();

export interface StarknetLink {
  /** True when a ledger contract address is configured. */
  configured: boolean;
  wallets: WalletWithStarknetFeatures[];
  address?: string;
  connect: (wallet: WalletWithStarknetFeatures) => Promise<void>;
  disconnect: () => void;
  /** Sends one call to the ledger and waits for it to be accepted. Returns the transaction hash. */
  post: (entrypoint: 'submit_order' | 'cancel_order', calldata: string[]) => Promise<string>;
}

export function useStarknetWallet(): StarknetLink {
  const [wallets, setWallets] = useState<WalletWithStarknetFeatures[]>(() => store.getWallets());
  const [account, setAccount] = useState<WalletAccountV6 | null>(null);

  useEffect(() => store.subscribe((ws) => setWallets([...ws])), []);

  const connect = useCallback(async (wallet: WalletWithStarknetFeatures) => {
    const next = await WalletAccountV6.connect({ nodeUrl: '/api/starknet-rpc' }, wallet);
    const walletChain = BigInt(await walletV6.requestChainId(wallet));
    if (walletChain !== MAINNET) throw new Error('Switch your Starknet wallet to Starknet Mainnet.');
    setAccount(next);
  }, []);

  const post = useCallback(async (entrypoint: 'submit_order' | 'cancel_order', calldata: string[]) => {
    if (!starknetLedger.address) throw new Error('The Starknet ledger is not deployed yet.');
    if (!account) throw new Error('Connect a Starknet wallet first.');
    const { transaction_hash } = await account.execute([{ contractAddress: starknetLedger.address, entrypoint, calldata }]);
    await account.provider.waitForTransaction(transaction_hash);
    return transaction_hash;
  }, [account]);

  return { configured: Boolean(starknetLedger.address), wallets, address: account?.address, connect, disconnect: () => setAccount(null), post };
}
