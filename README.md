# Nullpools Web

The Nullpools web client brings compatible token-pair markets, community liquidity, and supported execution routes into one interface.

> Privacy pools for any compatible token pair. Powered by Starknet shielded accounts, EVM and Solana connectivity, programmable execution, community liquidity, and cross-source routing.

Nullpools brings open pool creation, programmable execution, community liquidity, and cross-source routing into one interface. Starknet shielded accounts provide the privacy architecture, with EVM and Solana connectivity as part of the multi-chain product direction.

## Capabilities

- Permissionless pools for compatible token pairs.
- Programmable liquidity through Uniswap v4 Pools and Hooks, Meteora DLMM, Orca Whirlpools, and Raydium AMM/CLMM.
- Multiple independent liquidity providers per pool.
- Route comparison across Nullpools liquidity, KyberSwap, Matcha, Meteora, Orca, and Raydium.
- Starknet STRK20 shielded-account and private-note flows.
- EVM and Solana wallet/network connectivity.

## Network connectivity

- **EVM:** Robinhood Chain, Ethereum, Base, and BNB Chain.
- **Solana:** Meteora DLMM, Orca Whirlpools, and Raydium AMM/CLMM.
- **Starknet:** Shadow Accounts and STRK20 shielded accounts.

## Get started

### Requirements

- Node.js 20 or newer
- pnpm 10

```sh
pnpm install
pnpm dev
```

The app uses Vite's default development port. API requests use the `/api` path. Point that path to a compatible API service when running the full application.

## Quality checks

```sh
pnpm typecheck
pnpm test
pnpm build
```

## Code map

- `apps/web` — React/Vite application, wallet integrations, and market experience.
- `packages/api-client-react` — generated React Query client used by the app.

The generated client is kept alongside the app so the web repository can install and build independently. Its interface source is maintained in the API Client Contracts repository.
