export interface ChangelogEntry {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  title: string;
  /** Plain-language summary of what shipped. */
  summary: string;
  items: string[];
  /** Public repository and the commit or folder that holds the work. */
  source: { label: string; href: string };
}

const org = 'https://github.com/nullpoolscom';

/** Newest first. Add an entry whenever something ships, then run `pnpm changelog` to refresh the feed and CHANGELOG.md. */
export const changelog: readonly ChangelogEntry[] = [
  {
    date: '2026-12-16',
    title: 'One app for everything',
    summary: 'The exchange and relayer pages are now a single app at /app, with a sidebar for Overview, Swap, Liquidity, Shadow markets, Orders, Network and Account.',
    items: [
      'Balances, swaps, deposits, withdrawals and orders work as before, now in one place. Old /exchange and /relayer links redirect.',
      'Relayer setup moved into the Network section.',
      'Real logos for all seven chains, Starknet, common tokens and Nullpools.',
      'Liquidity, Shadow markets and Create market are previews with sample data. They are clearly marked and cannot move funds until the liquidity contract exists.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-16',
    title: 'Starknet ledger for signed orders',
    summary: 'Signed orders can now be posted to a small Starknet contract, and relayers read them from there. Funds never leave the EVM vault.',
    items: [
      'New Starknet ledger contract: it only records signed orders and cancels as events. It has no owner, no upgrade key and holds no funds. It builds and passes its 9 tests in CI. Unaudited and not deployed yet.',
      'The exchange can post a signed swap or withdrawal to the ledger with a Starknet wallet, or keep using the relayer feed.',
      'The relayer reads the ledger over a public Starknet RPC, checks every ML-DSA signature itself, and ignores forged or changed orders. Tests cover this.',
      'The vault still checks the signature again before moving anything.',
    ],
    source: { label: 'nullpools-docs', href: `${org}/nullpools-docs` },
  },
  {
    date: '2026-12-16',
    title: 'Exchange rebuilt on the shared vault',
    summary: 'The exchange now works directly against the ownerless vault on any supported chain.',
    items: [
      'Shadow account: create it with 24 recovery words, restore it from them, and lock or unlock it in the browser.',
      'Deposit, swap, withdraw and orders tabs, with a chain picker for all seven chains.',
      'Sign and send an order to relayers, or execute it yourself from your own wallet.',
      'Tests prove a relayer cannot redirect a withdrawal or raise its fee, and that deposit, self-relay, replay protection and cancel work against the real ML-DSA verifier.',
      'Removed the old Shield, Unshield, STRK20 and LayerZero screens.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-16',
    title: 'Relayer program and relayer page',
    summary: 'Anyone can run a relayer around the clock and earn the fee signed into each order.',
    items: [
      'A relayer process that serves several chains at once, checks that an order is profitable before sending it, and pays its own gas.',
      'Docker image, example config and a README for running it on your own server.',
      'A relayer page that checks your wallet balance per chain and generates the config for you. It never holds a private key.',
      'End-to-end test: a relayer executes a real signed withdrawal and earns exactly the fee minus gas, and skips low-fee, replayed and reserved orders.',
    ],
    source: { label: 'monorepo', href: 'https://github.com/nullpoolscom' },
  },
  {
    date: '2026-12-16',
    title: 'Signed order feed and multi-chain quotes',
    summary: 'Orders signed by users are published to a feed that relayers read.',
    items: [
      'POST and GET /orders verify every ML-DSA signature, the vault, the chain, the fee cap and the route before accepting an order.',
      'Swap quotes work on Robinhood Chain, Ethereum, HyperEVM, BNB Chain, Base and Polygon.',
    ],
    source: { label: 'monorepo', href: 'https://github.com/nullpoolscom' },
  },
  {
    date: '2026-12-16',
    title: 'Ownerless vault with post-quantum accounts',
    summary: 'One shared vault per chain, with no owner and no upgrade key.',
    items: [
      'Accounts are ML-DSA-44 keys, verified on chain by the Fireblocks verifier. The account ID is the hash of the key.',
      'Route-based swaps through a stateless executor; the vault measures its own balance changes and enforces the minimum output.',
      'Relayer fee signed into each order, capped at 1% in the contract.',
      'Deterministic CREATE2 deploy scripts so the vault has the same address on every chain.',
      'Eleven end-to-end tests with real signatures. The contracts are unaudited and not deployed to mainnet yet.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-16',
    title: 'New site and landing page',
    summary: 'The site now explains shadow markets, ML-DSA accounts and relayers.',
    items: [
      'New landing narrative, fee plans, FAQ and principles.',
      'Real logos for every supported chain.',
      'A silver accent and one background across the landing, relayer and exchange pages.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
];
