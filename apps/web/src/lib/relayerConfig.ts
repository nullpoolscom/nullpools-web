import { starknetLedger, type EvmChainInfo } from './evmChains';

/** The relayer appends /orders to this, and the API lives under /api. nullpools.com forwards /api to the API service. */
export const RELAYER_API_URL = 'https://nullpools.com/api';
const VAULT_PLACEHOLDER = '<vault address, published at launch>';

/** `.env` for the relayer process. The private key is deliberately a placeholder: it lives only on the operator's server. */
export function buildRelayerEnv(chains: readonly EvmChainInfo[], apiUrl = RELAYER_API_URL): string {
  const vault = chains.find((c) => c.vault)?.vault ?? VAULT_PLACEHOLDER;
  return [
    '# Fill the key on your own server only. Never paste it on a website.',
    'RELAYER_PRIVATE_KEY=<fresh wallet that holds only gas money>',
    `CHAINS=${chains.map((c) => c.id).join(',')}`,
    `VAULT_ADDRESS=${vault}`,
    `API_URL=${apiUrl}`,
    'POLL_SECONDS=5',
    '# Optional: also read orders posted to the Starknet ledger (public RPC, no wallet needed)',
    `LEDGER_ADDRESS=${starknetLedger.address ?? '<ledger address, once deployed>'}`,
    'STARKNET_RPC_URL=https://starknet-rpc.publicnode.com',
  ].join('\n');
}

export const RELAYER_RUN_COMMANDS = [
  'cd relayer && pnpm install',
  'set -a; . ./.env; set +a && pnpm start',
  '# or: docker build -t nullpools-relayer . && docker run -d --restart unless-stopped --env-file .env nullpools-relayer',
].join('\n');
