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
/** Protocol and contract changes only, newest first. Site and app design changes are not listed here. Add an entry when a contract, the ledger, the relayer or the order flow changes, then run `pnpm changelog` to refresh the feed and CHANGELOG.md. */
export const changelog: readonly ChangelogEntry[] = [
  {
    date: '2026-12-17',
    title: 'Markets are now called shadow pools',
    summary: 'The app, the site and the docs call a token pair with liquidity a shadow pool, because swaps can also go through the aggregator for any token.',
    items: [
      'The Shadow markets page is now Shadow pools, and Create market is now Create pool. Nothing changes on-chain: the vault still emits MarketCreated and the API still serves /markets.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Markets are stored in a database and listed across all chains',
    summary: 'The API now indexes every market of the vault, so the Shadow markets page shows the same list to everyone without reading chain logs.',
    items: [
      'The API reads the vault\'s market creation events on each chain and keeps the pair and token names in its database, and never publishes pool sizes. A new market is listed as soon as its transaction is reported.',
      'The Shadow markets page lists markets from all chains, with a chain filter and a search by name, symbol, token contract or pool id. The pair lookup by token address is removed.',
      'If the API cannot be reached the app falls back to scanning the chain itself and says when the scan was partial.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Anyone can relay from the app, and there is no default relayer',
    summary: 'The new Feed page lists every open order and lets anyone execute one from their own wallet. The fallback mode and the team-run default relayer are gone.',
    items: [
      'The Feed page lists every open order on a chain. Before it asks your wallet it dry-runs the transaction and shows the fee you earn, the real gas and what is left. You pay the gas up front and the fee in the order is paid to your wallet when the transaction succeeds.',
      'The Feed page reads open orders from the relayer API and from the Starknet ledger, so orders stay visible after the API restarts. Every ledger order is checked against its signature before it is listed.',
      'The relayer no longer has a fallback mode and the API no longer marks a default relayer. Orders in the relayer feed are executed by whoever runs a relayer or uses the Feed page.',
      'An order you execute yourself signs no relayer fee, so it has no minimum amount. An order sent through a relayer shows its minimum amount before you sign, and the app points to executing it yourself when the amount is too small.',
    ],
    source: { label: 'nullpools-web', href: `${org}/nullpools-web` },
  },
  {
    date: '2026-12-17',
    title: 'Fallback relayer and a public list of ready relayers',
    summary: 'A relayer can now run as a fallback that only steps in when no other relayer is online, and the API lists which relayers are ready.',
    items: [
      'In fallback mode a relayer waits on each order while another relayer is ready on that chain, and takes it only if nobody else did in time. With no other relayer ready it acts at once. A relayer without this setting always acts, as before.',
      'Relayers send a signed heartbeat every 20 seconds, and the API lists the ones that did in the last minute. A heartbeat shows the process is up and holds its key, not that its wallet has gas.',
      'A chain where the vault is not deployed yet is skipped quietly, and the relayer starts serving it once the vault appears there.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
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
    title: 'ApeChain replaces Blast in the 40-chain list',
    summary: 'Blast is shutting down, so ApeChain takes its place and the list still has 40 EVM chains.',
    items: [
      'ApeChain runs ArbOS 59, read on chain, which includes the Cancun opcodes the verifier needs.',
      'The relayer and the app share one chain list, and a test keeps the two copies identical.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
  },
  {
    date: '2026-12-17',
    title: 'Relayers price token fees from market data',
    summary: 'A relayer can now take orders whose fee is paid in an ERC-20 token, not only in the native coin.',
    items: [
      'ERC-20 fees are priced from DexScreener and GeckoTerminal, using pairs with at least $5,000 of liquidity, and any order whose fee covers the gas is accepted.',
      'A token with no market price is skipped unless the operator allows it, and a price service that does not answer means the order is retried later.',
      'Elysium prices its native HYPE through WHYPE on HyperEVM.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
  },
  {
    date: '2026-12-17',
    title: 'Starknet ledger on mainnet, first contracts retired',
    summary: 'The signed-order ledger is live on Starknet mainnet and the vault is live on Robinhood Chain. The first contract set is gone.',
    items: [
      'The ledger is a public mailbox for signed orders. It has no owner, no upgrade key and holds no funds, and its source is verified on Voyager.',
      'The relayer reads the ledger over a public Starknet RPC and checks every ML-DSA signature itself. The vault checks the signature again before it moves anything.',
      'The earlier Starknet messaging contracts and the first EVM contracts are removed.',
      'A deposit forwarder is added: an optional deposit-by-transfer address, one per account and token. It is not a private route.',
      'The private route always passes through Starknet.',
    ],
    source: { label: 'nullpools-starknet', href: `${org}/nullpools-starknet` },
  },
  {
    date: '2026-12-16',
    title: 'Pools, liquidity and fee claims',
    summary: 'The vault supports a market for any token pair, adding and removing liquidity, swapping through a pool, and claiming fees.',
    items: [
      'One constant-product pool per token pair per chain, priced by the first deposit. The price follows trades and arbitrage; there is no oracle.',
      'In this first version the 1% swap fee split 50% to the market creator, 20% to a treasury address fixed at deployment and 30% to liquidity providers. Vault v2 changed the split.',
      'Every action is a signed ML-DSA order that any relayer can send. The ledger and the relayer accept the new order kinds.',
      'All of it is covered by tests.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-16',
    title: '40 chains, and anyone can deploy one',
    summary: 'The pool can be deployed on any EVM chain that can run it, at the same address everywhere.',
    items: [
      'Deploying sends three fixed contracts through the standard CREATE2 proxy. The address is the same on every chain, the deployer pays the one-time gas and gets no special rights.',
      'A chain must run the Cancun opcodes (the verifier uses MCOPY) and have the CREATE2 proxy. The deploy script tests both before anything is sent.',
      'Checked against each chain’s documentation: Metis, Kava and Polygon zkEVM cannot run the verifier and are left out.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-16',
    title: 'Relayer program',
    summary: 'Anyone can run a relayer around the clock and earn the fee signed into each order.',
    items: [
      'A relayer process that serves several chains at once, checks that an order is profitable before sending it, and pays its own gas.',
      'Docker image, example config and a README for running it on your own server.',
      'End-to-end test: a relayer executes a real signed withdrawal and earns exactly the fee minus gas, and skips low-fee, replayed and reserved orders.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
  },
  {
    date: '2026-12-16',
    title: 'Starknet ledger for signed orders',
    summary: 'Signed orders can be posted to a small Starknet contract, and relayers read them from there. Funds never leave the EVM vault.',
    items: [
      'The ledger only records signed orders and cancels as events. It has no owner, no upgrade key and holds no funds. It builds and passes its tests in CI.',
      'The relayer reads the ledger, checks every ML-DSA signature itself, and ignores forged or changed orders. Tests cover this.',
      'The vault still checks the signature again before moving anything.',
    ],
    source: { label: 'nullpools-starknet', href: `${org}/nullpools-starknet` },
  },
  {
    date: '2026-12-16',
    title: 'Signed order feed',
    summary: 'Orders signed by users are published to a feed that relayers read.',
    items: [
      'POST and GET /orders verify every ML-DSA signature, the vault, the chain, the fee cap and the route before accepting an order.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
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
      'Tests prove a relayer cannot redirect a withdrawal or raise its fee, and that deposit, self-relay, replay protection and cancel work against the real ML-DSA verifier.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-06',
    title: 'First contract set',
    summary: 'The first Foundry and Cairo contracts, with tests and deploy scripts. This design was replaced on 2026-12-16 and 2026-12-17.',
    items: [
      'EVM contracts with Foundry tests and deployment and verification scripts.',
      'Starknet messaging and token contracts with Cairo tests and deployment utilities.',
      'Replaced by the ownerless vault and the Starknet ledger, and removed.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
];
