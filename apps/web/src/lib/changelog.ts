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
    date: '2026-12-17',
    title: 'Smoother hero light and tidier chain lists',
    summary: 'The hero light now drifts at a steady pace, and the chain lists are laid out in even rows.',
    items: [
      'The light on the right of the hero moves left at a constant speed and loops without a jump.',
      'The chain list on the relayer page uses the full page width in five even rows, and the shared pool card on the architecture page shows two even rows with a note that more chains are coming.',
      'The note in the getting started guide now says Nullpools is an MVP and the contract is not audited yet.',
      'On phones the chain list on the relayer page is four rows that keep scrolling, alternating direction, with no break between loops.',
      'The header button now reads "Enter Nullpools" and stays visible next to the menu on phones, and the main hero button opens the documentation.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'New headline and page description',
    summary: 'The landing page now leads with "Reimagining AMMs for the post-quantum era." and a clearer description of what you can do.',
    items: [
      'The hero explains that pools are permissionless, that anyone can add liquidity and earn fees, and that swaps can go through a pool or an aggregator.',
      'The page title, description and social preview text use the same wording.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Vault v2 on Robinhood Chain',
    summary: 'A new vault replaces v1 with a fairer fee split for liquidity providers and a clear rule for taxed tokens.',
    items: [
      'The 1% pool fee is now split 0.1% to the market creator, 0.7% to liquidity providers and 0.2% to the treasury (v1 split it 0.5%, 0.3% and 0.2%).',
      'A deposit of a token that charges a transfer tax is credited with what actually arrives, and a deposit that loses more than 5% is refused. A withdrawal is refused when a token takes more from the vault than it sends.',
      'The vault, its verifier and its helper are at new addresses, the same on every chain. The vault address ends in 00000. Vault v1 held no funds and saw no activity, so nothing has to move.',
      'The contract is not audited yet. Try it with small amounts first.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-17',
    title: 'Default pairs, one token per pair and a clearer selected state',
    summary: 'Swap and new markets now open on the chain\'s native coin and a stablecoin, a token can no longer be paired with itself, and the option you pick is easy to see.',
    items: [
      'The token list can now be searched by name or symbol. Matches on the current chain come from DexScreener and show the name, the address and the liquidity. Picking one fills in its address, the app reads the token from the chain, and you confirm with Add and pick.',
      'Berachain, Manta, Katana and Soneium now start with a stablecoin too (USDC.e, USDC, vbUSDC and USDC.e), each checked against live DexScreener pairs priced near $1.',
      'Each chain now starts with its native coin and its main stablecoin (USDG on Robinhood Chain, USDC or USDT on the others), taken from the issuer\'s or the chain\'s own documentation. A chain without a verified address starts with the native coin alone.',
      'Swap, create market and add liquidity can no longer use the same token on both sides, and the signing code refuses it too.',
      'The fee shown before you sign now also appears when you create a market, add or remove liquidity and claim fees. The private route reads the fee once, so the amount sent and the amount signed always match.',
      'The selected option in every choice (delivery, slippage, route, share of liquidity) is solid orange.',
      'The Starknet wallet delivery option is removed from the app. You can still send an order to the relayer feed or execute it yourself.',
      'More chains now find a price for their wrapped native coin, and twelve more chains are added to the GeckoTerminal price source.',
      'Blast is removed from the chain list because it is shutting down. ApeChain takes its place, so the app still lists 40 EVM chains. ApeChain runs ArbOS 59 (read on-chain), which includes the Cancun opcodes the verifier needs, and it starts with APE and bridged USDC.e as its default pair.',
      'Elysium now prices its native HYPE through WHYPE on Elysium and starts with HYPE and KNTQ as its default pair.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Relayer fee from live gas, market prices and token logos',
    summary: 'A relayer fee that follows the network gas, a second amount that fills itself in when you create a market, and logos that come from each token\'s own contract.',
    items: [
      'The relayer fee is the network gas of your order with a 20% margin, plus 0.2% of the amount, signed into every order. There is nothing to choose, and the dialog shows the amount before you sign. A token with no market price pays a flat 0.25% instead. The vault still never accepts a fee above 1%.',
      'Create market now needs a market price for both tokens, from DexScreener or GeckoTerminal, so a token with no pair of at least $5,000 liquidity cannot get a market. If a price service does not answer you are asked to try again, never told the token has no price.',
      'The same token can no longer be picked on both sides of a new market.',
      'Every token list now opens with a search field. Type to filter, or paste a contract address: the token is looked up on the chain and you can add it and pick it in one click.',
      'Relayers now price ERC-20 fees from DexScreener and GeckoTerminal and take any order whose fee covers the gas. A token with no market price is skipped unless the operator allows it, and a price service that does not answer only delays the order to the next poll.',
      'Create market: type one amount and the other fills in for equal USD value, using DexScreener prices from a pair with at least $5,000 liquidity. You can still edit either amount, and with no market price you enter both yourself.',
      'Token logos are looked up by chain and contract address on DexScreener, so a token that only shares a symbol with a famous one no longer borrows its logo.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Live on Robinhood Chain and Starknet',
    summary: 'The vault is deployed on Robinhood Chain and the signed-order ledger is deployed on Starknet mainnet, both with verified source.',
    items: [
      'Deposits, withdrawals, swaps, markets and liquidity run against the live vault.',
      'Orders can go through the relayer feed. Nullpools also posts them to the public Starknet ledger from its own wallet, so your wallet never appears there.',
      'The private route always passes through Starknet and needs no refund address.',
      'Anyone can run a relayer with a fresh gas-only wallet. The setup page now shows the right feed address.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-16',
    title: '40 chains, and anyone can deploy one',
    summary: 'The app now lists 40 EVM chains instead of seven, all on public RPC endpoints. If the pool is not deployed on a chain you want, you can deploy it from your own wallet.',
    items: [
      'A new Chains page shows where the pool is deployed, found by looking for its code at the fixed address on each chain.',
      'Deploying on a chain sends three fixed contracts through the standard CREATE2 proxy. The address is the same everywhere, you pay the one-time gas, and you get no special rights.',
      'Before anything is sent, the app tests that the chain can run the contracts (Cancun opcodes) and has the CREATE2 proxy.',
      'Checked against each chain’s documentation: Metis, Kava and Polygon zkEVM cannot run the verifier and are left out. The compatibility table is in the docs.',
      'The Overview shows only chains where the pool is deployed. Chain pickers are searchable.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-16',
    title: 'Pools, liquidity and fee claims',
    summary: 'The vault contract now supports creating a market for any token pair, adding and removing liquidity, swapping through a pool, and claiming fees. All of it is covered by tests.',
    items: [
      'One constant-product pool per token pair per chain, priced by the first deposit. The price follows trades and arbitrage; there is no oracle.',
      'The 1% swap fee splits 50% to the market creator, 20% to a treasury address fixed at deployment, and 30% stays in the pool for liquidity providers.',
      'Every action is a signed ML-DSA order that any relayer can send. The Starknet ledger and relayer accept the new order kinds.',
      'The app has market creation, add and remove liquidity, pool swaps and fee claims. They work once the pool is live on a chain.',
    ],
    source: { label: 'nullpools-docs', href: `${org}/nullpools-docs` },
  },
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
      'New Starknet ledger contract: it only records signed orders and cancels as events. It has no owner, no upgrade key and holds no funds. It builds and passes its 9 tests in CI.',
      'The exchange can post a signed swap or withdrawal to the ledger with a Starknet wallet, or keep using the relayer feed.',
      'The relayer reads the ledger over a public Starknet RPC, checks every ML-DSA signature itself, and ignores forged or changed orders. Tests cover this.',
      'The vault still checks the signature again before moving anything.',
    ],
    source: { label: 'nullpools-docs', href: `${org}/nullpools-docs` },
  },
  {
    date: '2026-12-16',
    title: 'Exchange rebuilt on the shared pool',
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
    summary: 'One shared pool per chain, with no owner and no upgrade key.',
    items: [
      'Accounts are ML-DSA-44 keys, verified on chain by the Fireblocks verifier. The account ID is the hash of the key.',
      'Route-based swaps through a stateless executor; the vault measures its own balance changes and enforces the minimum output.',
      'Relayer fee signed into each order, capped at 1% in the contract.',
      'Deterministic CREATE2 deploy scripts so the vault has the same address on every chain.',
      'Eleven end-to-end tests with real signatures.',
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
