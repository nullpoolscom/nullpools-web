# Deploying Nullpools Web

The web client is a static Vite build served with `vite preview`. Any Node 20+
host works with the commands below: a VPS, a container platform or a managed
app host.

## What you need before it is fully functional

The app calls same-origin `/api/*` endpoints. They are served by
[nullpools-api](https://github.com/nullpoolscom/nullpools-api); deploy it first
(see its `DEPLOY.md`) and point this service at it with `API_PROXY_TARGET`.
Without it the interface loads, but RPC reads, quotes, the Feed and the private
route fail. The paths used by the web client are:

- `/api/robinhood-rpc`, `/api/starknet-rpc` — allowlisted read-only RPC proxies (public RPCs)
- `/api/kyber/quote`, `/api/zero-x/quote` — aggregator quotes
- `/api/orders`, `/api/orders/{id}`, `/api/orders/{id}/tx` — the signed-order feed
- `/api/markets`, `/api/markets/report` — pools indexed from the vault
- `/api/relayers` — relayer bots that are online
- `/api/swap-route/*` — the private route (third-party exchange proxy)

The OpenAPI contract is in
[nullpools-api-client](https://github.com/nullpoolscom/nullpools-api-client).

## Where to deploy

Pick any host that can run a Node 20+ process (or a container) and give it a
public HTTPS address:

- **A VPS or your own server.** Run the start command under a process manager
  (systemd or pm2) and put a reverse proxy such as Caddy or nginx in front of it
  for TLS.
- **A container platform.** Build an image that installs with pnpm, runs the
  build, and starts with the start command below.
- **A managed app host.** Connect this repo, use the install, build and start
  commands from the table below, and let the host provide `PORT`.

Setup, whichever you choose:

1. Add the variables from `.env.example` to the host. `VITE_*` values are baked
   in at build time, so rebuild after changing them.
2. Set `API_PROXY_TARGET` to the `nullpools-api` URL. Use its private network
   address if both run on the same network, otherwise its public `https://`
   address. Also add this site's public URL to the API's `ALLOWED_ORIGINS`.
3. Point your domain at the host. By default any host name is accepted. To
   restrict it, set `PREVIEW_ALLOWED_HOSTS` to your domains (comma-separated, a
   leading dot allows subdomains).
4. Check that `/` loads and that `/api/*` reaches the API.

## Commands

| Step | Command |
|---|---|
| Install | `pnpm install --frozen-lockfile` |
| Build | `pnpm build` |
| Start | `pnpm start` (reads `PORT`, defaults to 4173) |

Requires Node.js 20 or newer (`.node-version` pins 22) and pnpm 10.

## Chains, deploying and the vault address

The app supports the chains in `src/lib/chains.json` (see `docs/CHAINS.md`). All RPC endpoints are public. Nothing needs configuring per chain.

| Variable | What it is |
| --- | --- |
| `VITE_VAULT_ADDRESS` | The pool address, the same on every chain. Printed by `deploy.mjs export`. |
| `VITE_VAULT_FROM_BLOCK_<chainId>` | Optional. The block the pool was deployed in on that chain, so market discovery starts there. |
| `VITE_REOWN_PROJECT_ID` | Wallet connection. |

To let anyone deploy the pool on a chain from their own wallet (they pay the gas), publish the deployment file once. The treasury is part of the contract and cannot change afterwards:

```
node evm/deploy/deploy.mjs export --treasury 0x… --out web/apps/web/public/activation.json
```

The app compares the file's vault address with `VITE_VAULT_ADDRESS` and refuses to deploy if they differ. Run `node evm/deploy/check-chains.mjs` from a normal machine to test every chain's public RPC, the CREATE2 proxy and the Cancun opcodes.
