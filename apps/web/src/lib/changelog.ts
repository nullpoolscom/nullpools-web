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
    date: '2026-12-25',
    title: 'Arc and Stable join the chain list, MegaETH leaves',
    summary: 'Arc (chain id 5042) and Stable (988) are added and MegaETH is removed, so the list now has 41 EVM chains.',
    items: [
      'Arc is Circle\'s USDC-gas chain and Stable is the USDT0-gas chain. Both are public mainnets; the app reads them through their public RPC endpoints.',
      'Both pay gas in a dollar stablecoin, so the native coin and its ERC-20 form are the same money with different decimals. Pools on these chains should use the ERC-20 form.',
      'Stable is marked "check" because its docs do not confirm the Cancun opcodes the verifier needs. The app tests the chain on-chain before sending anything.',
      'MegaETH is removed because most of its ecosystem moved to other chains. The chain itself still runs.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-22',
    title: 'Orders are kept in a database and read from the Starknet ledger once',
    summary: 'The order feed no longer loses orders when the API restarts, and it no longer needs every browser to call a Starknet node.',
    items: [
      'The API stores open orders in Postgres. A restart or redeploy keeps them.',
      'The API reads the Starknet ledger itself and adds every valid, signed order it finds, so an order posted straight to the ledger shows up in the feed too. The ledger stays the source of truth, and anyone can still read it directly.',
      'An order is marked executed once the vault has used its nonce. It leaves the open list and stays visible as "Recently executed" for a week; cancelled orders are kept the same way.',
      'The feed in the app reads the API first and falls back to reading the ledger directly only when the API is down. The browser reader also had its Starknet calls rejected by the RPC proxy; that is fixed.',
    ],
    source: { label: 'nullpools-api', href: `${org}/nullpools-api` },
  },
  {
    date: '2026-12-21',
    title: 'Vault v2 is live on Base, Ink and Elysium',
    summary: 'The vault is now active on Base (chain id 8453), Ink (57073) and Elysium (99901), next to Ethereum, Robinhood Chain and BNB Chain, at the same address.',
    items: [
      'The vault, the ML-DSA verifier and the Keccak helper were created through the same CREATE2 proxy, so every address matches the other chains.',
      'The first pools on these chains were created without a relayer: the orders were signed off-chain and sent straight to the vault. Base has ETH/VVV, ETH/USDC and QUADRA/ETH, Ink has kBTC/USDC, and Elysium has MONTRA/KNTQ.',
      'The order feed and the pool index now cover Ink, so pools created there show up in the app.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-20',
    title: 'Kaia joins the chain list',
    summary: 'Kaia (chain id 8217) is added, so the list is back to 40 EVM chains.',
    items: [
      'Kaia runs the Cancun opcodes the verifier needs, and the app reads it through the Kaia Foundation public RPC.',
      'The vault is not activated on Kaia yet. Anyone can activate it from their own wallet, and the app checks the chain on-chain before sending anything.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-20',
    title: 'Vault v2 is live on Ethereum',
    summary: 'The vault is now active on Ethereum (chain id 1) as well as Robinhood Chain and BNB Chain, at the same address.',
    items: [
      'The vault was created in block 26670259 through the same CREATE2 proxy, so the vault, verifier and helper addresses match the other chains.',
      'Anyone can activate a chain from their own wallet. Activation costs gas once; the vault has no owner and nobody gets special rights from deploying it.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
  },
  {
    date: '2026-12-20',
    title: 'Lisk leaves the chain list',
    summary: 'The Lisk chain shut down on 2 November 2026, so it is removed. The list now has 39 EVM chains.',
    items: [
      "Lisk's public RPC no longer resolves, so the chain could not be checked or activated. It is gone from the app, the API index and the relayer.",
      'The vault was not live on Lisk, so nothing has to move.',
    ],
    source: { label: 'nullpools-relayer', href: `${org}/nullpools-relayer` },
  },
  {
    date: '2026-12-18',
    title: 'Vault v2 is live on BNB Chain',
    summary: 'The vault is now active on BNB Chain (chain id 56) as well as Robinhood Chain, at the same address.',
    items: [
      'The vault, the ML-DSA verifier and the Keccak helper are deployed through the same CREATE2 proxy, so the addresses match the ones on Robinhood Chain.',
      'The app reads the per-chain activation record, so BNB Chain accounts, pools and orders work as soon as the vault has code there.',
    ],
    source: { label: 'nullpools-evm', href: `${org}/nullpools-evm` },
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
