# Nullpools Web

The Nullpools web client: shadow swap pools on EVM chains, run from a post-quantum account in your browser.

Nullpools is now post-quantum first. Your account is an off-chain ML-DSA (FIPS 204) key derived from 24 recovery words and kept encrypted in your browser, not a wallet. There are two ways to fund it:

- **Direct deposit.** Your wallet calls the vault. It is the simplest path, but the deposit event records your wallet next to your account, so the two are linked on-chain.
- **Private route.** Funds travel through an exchange route and arrive from a one-time wallet, so nothing on-chain links your account to your wallet.

## What you can do

- **Create or restore an account.** 24 recovery words derive an ML-DSA (FIPS 204) key. A passphrase encrypts it in the browser. Lose the words and nobody can recover the account.
- **Deposit.** Direct from your wallet, or through the private route.
- **Swap.** Through a Nullpools pool (1% pool fee) or through an aggregator (KyberSwap or 0x/Matcha, no pool fee). Both quotes are shown before you sign.
- **Pools and liquidity.** Create a pool for any token pair, add and remove liquidity, claim fees. The Liquidity page lists your positions on every chain by default, with a chain filter. Pool fee split: 10% creator, 70% liquidity providers, 20% treasury.
- **Orders.** Every action is a signed order. Send it to the Feed or execute it from your own wallet.
- **Feed.** Anyone can execute a posted order from their own wallet. The page dry-runs it, shows the gas, and pays the signed fee to the wallet that executes it. Orders from the public Starknet ledger carry a "Starknet ledger" badge. See also `/become-relayer` for the optional relayer bot. The Feed reads the API's order list (kept in a database, filled from the Starknet ledger) and falls back to reading the ledger directly only when the API is down. Orders that already ran stay listed under "Recently executed" for a week.
- **Chains.** More than 40 EVM chains are listed (41 today). Anyone can activate the vault on a chain from their own wallet. The vault has the same address on every chain; today it is live on Robinhood Chain, BNB Chain, Ethereum, Base, Ink and Elysium. Wallet connection starts on Ethereum, because wallets such as MetaMask do not know Robinhood Chain yet; the app adds or switches chains only when an action needs one. If a wallet still refuses to connect, a notice offers to add Robinhood Chain to it, because wallets such as MetaMask can decline until they know that chain.
- **Docs and changelog.** User documentation at `/docs`, protocol changes at `/changelog`, which also lists the latest pools from the pool index, updated by itself.
- **Public files.** `/openapi.yaml` is the published API description, a copy of `openapi/openapi.yaml` in `nullpools-api-client`, covering health, RPC proxies, quotes, orders, markets, relayers and the private route; update both together. The site links it with `<link rel="service-desc">` in `index.html`, an API link in the footer and a line in the docs introduction, which also links the npm packages. `/sitemap.xml` lists the public pages plus `/openapi.yaml` and `/llms.txt`, and `/robots.txt` points to it. `/llms.txt` is a plain-text index of the docs, the API description, the npm packages and the source repositories; HEY reads the API description from the sitemap or this file.

## Get started

### Requirements

- Node.js 22 (`.node-version`) and pnpm 10

```sh
pnpm install
pnpm dev
```

The app uses Vite's default development port. API requests use the `/api` path. Point that path to a compatible API service ([`nullpools-api`](https://github.com/nullpoolscom/nullpools-api)) when running the full application. Account creation, restore and the recovery-word check work offline.

## Quality checks

```sh
pnpm typecheck
pnpm test
pnpm build
```

## Code map

- `apps/web` — React/Vite application: account and ML-DSA, pools and orders, Feed, chain activation, docs and landing pages (the landing page explains Starknet as the order ledger).
- `packages/api-client-react` — generated React Query client for the API contract.

The generated client is kept alongside the app so the web repository can install and build independently. Its interface source is maintained in the API Client Contracts repository.

*contract not audited yet, try with small amounts first*
