# Deploying Nullpools Web

The web client is a static Vite build served with `vite preview`. This guide
uses Railway, but any Node 20+ host works with the same commands.

## What you need before it is fully functional

The app calls same-origin `/api/*` endpoints. The service behind them is **not
part of this repository**. Without it the interface loads, but RPC reads,
route quotes and privacy-account flows fail. The `/api` paths used by the web
client are:

- `/api/robinhood-rpc`, `/api/starknet-rpc` — allowlisted read-only RPC proxies
- `/api/kyber/quote`, `/api/zero-x/quote` — external route quotes
- `/api/pools/{poolId}/asset-registrations`
- `/api/privacy-accounts/*` — challenge, authorize, session, settlements

The OpenAPI contract is in
[nullpools-api-client](https://github.com/nullpoolscom/nullpools-api-client).
The `kyber` and `zero-x` quote paths are not yet described there.

Also, `generatedMainnetConfig.ts` ships with no contract addresses. Set the
`VITE_NULLPOOLS_*` variables (or regenerate that file) once the contracts are
deployed from `nullpools-evm` and `nullpools-starknet`.

## Railway

1. Create a new project and choose **Deploy from GitHub repo**, then pick
   `nullpoolscom/nullpools-web`. `railway.json` supplies the build and start
   commands, so no extra settings are needed.
2. Add the variables from `.env.example` under **Variables**. `VITE_*` values
   are baked in at build time, so redeploy after changing them.
3. If you run an API service in the same Railway project, set
   `API_PROXY_TARGET` to its private URL (for example
   `http://api.railway.internal:8080`).
4. Generate a domain under **Settings → Networking**. Railway domains are
   already allowed. For a custom domain, add it to `PREVIEW_ALLOWED_HOSTS`.

## Commands

| Step | Command |
|---|---|
| Install | `pnpm install --frozen-lockfile` |
| Build | `pnpm build` |
| Start | `pnpm --filter @nullpools/web serve` (reads `PORT`, defaults to 4173) |

Requires Node.js 20 or newer (`.node-version` pins 22) and pnpm 10.
