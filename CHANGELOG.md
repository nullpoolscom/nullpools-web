# Changelog

What ships, with the date and the public code behind it. Also at https://nullpools.com/changelog. The contracts are unaudited and not deployed to mainnet yet.

## 2026-12-16 · Starknet ledger for signed orders

Signed orders can now be posted to a small Starknet contract, and relayers read them from there. Funds never leave the EVM vault.

- New Starknet ledger contract: it only records signed orders and cancels as events. It has no owner, no upgrade key and holds no funds. It builds and passes its 9 tests in CI. Unaudited and not deployed yet.
- The exchange can post a signed swap or withdrawal to the ledger with a Starknet wallet, or keep using the relayer feed.
- The relayer reads the ledger over a public Starknet RPC, checks every ML-DSA signature itself, and ignores forged or changed orders. Tests cover this.
- The vault still checks the signature again before moving anything.

Code: [nullpools-docs](https://github.com/nullpoolscom/nullpools-docs)

## 2026-12-16 · Exchange rebuilt on the shared vault

The exchange now works directly against the ownerless vault on any supported chain.

- Shadow account: create it with 24 recovery words, restore it from them, and lock or unlock it in the browser.
- Deposit, swap, withdraw and orders tabs, with a chain picker for all seven chains.
- Sign and send an order to relayers, or execute it yourself from your own wallet.
- Tests prove a relayer cannot redirect a withdrawal or raise its fee, and that deposit, self-relay, replay protection and cancel work against the real ML-DSA verifier.
- Removed the old Shield, Unshield, STRK20 and LayerZero screens.

Code: [nullpools-web](https://github.com/nullpoolscom/nullpools-web)

## 2026-12-16 · Relayer program and relayer page

Anyone can run a relayer around the clock and earn the fee signed into each order.

- A relayer process that serves several chains at once, checks that an order is profitable before sending it, and pays its own gas.
- Docker image, example config and a README for running it on your own server.
- A relayer page that checks your wallet balance per chain and generates the config for you. It never holds a private key.
- End-to-end test: a relayer executes a real signed withdrawal and earns exactly the fee minus gas, and skips low-fee, replayed and reserved orders.

Code: [monorepo](https://github.com/nullpoolscom)

## 2026-12-16 · Signed order feed and multi-chain quotes

Orders signed by users are published to a feed that relayers read.

- POST and GET /orders verify every ML-DSA signature, the vault, the chain, the fee cap and the route before accepting an order.
- Swap quotes work on Robinhood Chain, Ethereum, HyperEVM, BNB Chain, Base and Polygon.

Code: [monorepo](https://github.com/nullpoolscom)

## 2026-12-16 · Ownerless vault with post-quantum accounts

One shared vault per chain, with no owner and no upgrade key.

- Accounts are ML-DSA-44 keys, verified on chain by the Fireblocks verifier. The account ID is the hash of the key.
- Route-based swaps through a stateless executor; the vault measures its own balance changes and enforces the minimum output.
- Relayer fee signed into each order, capped at 1% in the contract.
- Deterministic CREATE2 deploy scripts so the vault has the same address on every chain.
- Eleven end-to-end tests with real signatures. The contracts are unaudited and not deployed to mainnet yet.

Code: [nullpools-evm](https://github.com/nullpoolscom/nullpools-evm)

## 2026-12-16 · New site and landing page

The site now explains shadow markets, ML-DSA accounts and relayers.

- New landing narrative, fee plans, FAQ and principles.
- Real logos for every supported chain.
- A silver accent and one background across the landing, relayer and exchange pages.

Code: [nullpools-web](https://github.com/nullpoolscom/nullpools-web)
