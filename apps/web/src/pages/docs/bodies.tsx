import type { ComponentType } from 'react';
import { AccountFigure, ArchitectureFigure, DepositFigure, FeeFigure, OrderFigure, OverviewFigure, PrivacyFigure, RouteFigure } from './figures';
import { A, Callout, Code, H2, H3, OL, P, Split, Steps, Table, UL } from './ui';

const VAULT = '0xC33f5be802489609fFeeB08A7d983303e3700000';
const TREASURY = '0x5069d3E8141FAaBb2A942Bd369FE6d3a0846B938';

const Unaudited = () => (
  <Callout kind="warn" title="Use small amounts">
    <em>contract not audited yet, try with small amounts first</em>
  </Callout>
);

const Introduction = () => (
  <>
    <P>Nullpools lets you swap and provide liquidity from an account that is not your wallet. You deposit into a shared vault on a chain, sign orders with a post-quantum key, and a relayer submits them. Your wallet does not sign the trades.</P>
    <OverviewFigure />
    <H2>What you get</H2>
    <UL>
      <li><b>Accounts that are keys.</b> An account is an ML-DSA-44 key (FIPS 204). The account id is a hash of its public key.</li>
      <li><b>One vault per chain.</b> The same contract, at the same address on every chain. It has no owner, no proxy and no pause.</li>
      <li><b>Open relayers.</b> Anyone can submit a signed order and earn the fee you set, up to 1% of the amount.</li>
      <li><b>Shadow pools.</b> Anyone can create a pool for any token pair and earn a share of its fees.</li>
    </UL>
    <H2>What it does not do</H2>
    <P>Deposits, withdrawals, vault balances and events are public on-chain. Nullpools breaks the on-chain link between your wallet and your account when you use the private route. It does not hide that an account exists, what it holds, or what it trades.</P>
    <Unaudited />
    <P>New here? Start with <A to="/docs/quick-start">Quick start</A>, or read <A to="/docs/concepts">Key ideas</A> first.</P>
    <P>Building on Nullpools? The <A to="https://nullpools.com/openapi.yaml">API description</A> (OpenAPI 3.1) covers the signed-order feed, the market index, relayers, quotes and the private route. Typed clients are on npm: <A to="https://www.npmjs.com/package/@nullpools/api-client-react">@nullpools/api-client-react</A> and <A to="https://www.npmjs.com/package/@nullpools/api-zod">@nullpools/api-zod</A>.</P>
  </>
);

const QuickStart = () => (
  <>
    <Steps items={[
      { title: 'Create an account', body: <P>Open <A to="/app">the app</A>, choose Create account, write down the recovery words and set a passphrase. The passphrase locks the account in this browser only.</P> },
      { title: 'Check the chain is live', body: <P>Pick a chain. If it says the vault is not deployed, you can deploy it yourself from the app. See <A to="/docs/chains">Chains</A>.</P> },
      { title: 'Deposit', body: <P>Send funds into your account: directly from your wallet, by transfer to a deposit address, or through the <A to="/docs/private-route">private route</A>.</P> },
      { title: 'Trade or add liquidity', body: <P>Swap against a pool, or create one and add liquidity. Each action is an order you sign.</P> },
      { title: 'Withdraw', body: <P>Sign a withdrawal to any address. A relayer sends it and keeps the fee you set.</P> },
    ]} />
    <Callout kind="note">Nullpools is still an MVP and the contract is not audited yet. Start small: make one test deposit and one test withdrawal before moving real amounts.</Callout>
  </>
);

const Concepts = () => (
  <>
    <Table head={['Term', 'Meaning']} rows={[
      [<b key="a">Account</b>, 'A key pair. Funds in the vault are credited to its account id.'],
      [<b key="b">Account id</b>, 'keccak256 of the 20,545-byte ML-DSA-44 key blob. It is public.'],
      [<b key="c">Vault</b>, 'The contract that holds all funds on one chain and checks signatures.'],
      [<b key="d">Order</b>, 'A signed message: withdraw, swap, add liquidity, and so on. It has a nonce and a deadline.'],
      [<b key="e">Relayer</b>, "Anyone who submits an order and pays its gas, in return for the order's relayer fee."],
      [<b key="f">Pool</b>, 'One token pair and its liquidity inside the vault.'],
      [<b key="g">Ledger</b>, 'An optional Starknet contract used as a public mailbox for signed orders.'],
    ]} />
    <P>A signed order is only valid for one nonce, so it cannot be replayed. After its deadline it is dead. The default deadline in the app is one hour.</P>
  </>
);

const Account = () => (
  <>
    <AccountFigure />
    <H2>Recovery words</H2>
    <P>Your account comes from recovery words. Anyone with the words controls the account, and nobody can recover them for you. Write them down offline.</P>
    <H2>The passphrase</H2>
    <P>The app encrypts your seed in this browser with your passphrase (PBKDF2, then AES-GCM). It protects the copy stored here. It is not a second factor and it is not sent anywhere. If you lose both the browser data and the words, the funds are gone.</P>
    <H2>Account id</H2>
    <P>Your account id is public. Anyone can see which account holds what. Using the id does not reveal your wallet unless you deposit from that wallet.</P>
    <Callout kind="good" title="Post-quantum signatures">ML-DSA is the NIST post-quantum signature standard. The vault verifies it on-chain, so signatures stay valid if elliptic-curve keys are ever broken. Signatures are large, which is why orders cost more gas than a normal transfer.</Callout>
  </>
);

const Deposit = () => (
  <>
    <DepositFigure />
    <H2>1. Direct deposit</H2>
    <P>Your wallet calls <code>deposit</code> on the vault. It is the simplest path. The <code>Deposited</code> event records your wallet as the depositor, so your wallet and your account are linked on-chain.</P>
    <H2>2. Deposit by transfer</H2>
    <P>Each account and token has its own deposit address. Send to it from any wallet or exchange, even before anything is deployed there. Then anyone can run a sweep that moves the funds into your vault balance. The address cannot be redirected: it is fixed by your account id and the token.</P>
    <Callout kind="warn">This is a convenience, not a privacy feature. The transfer and the sweep are public, and the address is derived from your account id.</Callout>
    <H2>3. Private route</H2>
    <P>Funds travel through an exchange route and arrive from a one-time wallet. See <A to="/docs/private-route">Private route</A>.</P>
    <H3>Tokens</H3>
    <P>Native assets and ordinary ERC-20 tokens work. Tokens that take a fee on transfer are rejected, because the vault could not credit the right amount.</P>
  </>
);

const PrivateRoute = () => (
  <>
    <RouteFigure />
    <P>The private route lets you fund an account, or empty it, without your wallet appearing next to your account on-chain.</P>
    <H2>Deposit</H2>
    <OL>
      <li>You send the asset to an exchange deposit address.</li>
      <li>The route converts it, through Starknet when needed, and pays out to a one-time wallet derived from your account seed.</li>
      <li>The app sweeps that wallet into the vault, crediting your account.</li>
    </OL>
    <H2>Withdraw</H2>
    <P>You sign a withdrawal whose destination is the route's first deposit address. The route pays your final address.</P>
    <H2>What to expect</H2>
    <UL>
      <li>The app shows each step and a timestamped log. You can leave and resume.</li>
      <li>Version 1 supports native assets on a fixed set of chains. The app lists them.</li>
      <li>Routes take minutes, charge the exchange's fees and need gas on the one-time wallet. The app tells you the quote before you start.</li>
      <li>If something fails, use Recover funds in the dialog. Refund addresses are set when you create the route.</li>
    </UL>
    <Callout kind="warn" title="Limits">An exchange sees the amounts and addresses it handles, and it can refuse or delay an order. Chain-hopping can also attract attention from regulators or exchanges in some places. This is not legal advice.</Callout>
  </>
);

const Swap = () => (
  <>
    <P>A swap is a signed order. You pick the token you sell, the token you receive and a minimum you will accept. A relayer submits it and takes its fee from the amount you sell.</P>
    <UL>
      <li>The price comes from the pool's reserves. Larger swaps move the price more.</li>
      <li>Each swap pays a 1% pool fee on the gross output. See <A to="/docs/fees">Fees</A>.</li>
      <li>If the price moves past your minimum before the order executes, it reverts and costs you nothing but the relayer's gas.</li>
    </UL>
    <Callout kind="note">Your minimum amount is your protection. Set it deliberately.</Callout>
  </>
);

const Markets = () => (
  <>
    <P>Anyone can create a pool for a token pair. The creator deposits both tokens, which sets the starting price from their ratio. Liquidity is full range: it works at every price.</P>
    <H2>Adding and removing liquidity</H2>
    <P>Adding liquidity mints shares. Removing burns them and returns your part of the reserves. The first 1,000 shares of a pool are locked forever.</P>
    <H2>Earning</H2>
    <P>Liquidity providers share 70% of the pool fee, and the creator earns 10%. Claim from your account at any time.</P>
    <Callout kind="warn" title="Risks">Liquidity providers face price risk. Token issuers can freeze or blacklist balances held by the vault, which would affect a pool. Anyone can create a pool for any token, including a fake one, so check the token address.</Callout>
  </>
);

const Withdraw = () => (
  <>
    <P>A withdrawal is an order you sign: token, amount, destination, relayer fee and deadline. A relayer submits it. The vault checks the signature and pays the destination.</P>
    <UL>
      <li>The destination can be any address, including one that has never touched your wallet.</li>
      <li>The relayer fee is capped at 1% of the amount.</li>
      <li>If nobody submits it before the deadline, it expires and nothing moves.</li>
    </UL>
    <P>To avoid depending on the public feed, you can send the order yourself from an EVM wallet, at the cost of linking that wallet to the account.</P>
  </>
);

const Orders = () => (
  <>
    <OrderFigure />
    <H2>Delivery</H2>
    <Table head={['Path', 'What it does', 'Link to your wallet']} rows={[
      ['Feed', 'You post the signed order to the relayer feed. No wallet needed.', 'None from delivery'],
      ['Self', 'Your EVM wallet submits it to the vault.', 'Links that wallet'],
    ]} />
    <H2>Cancelling</H2>
    <P>Cancelling spends the order's nonce on-chain, so the order can never execute. Cancel if you posted an order you no longer want. An order you simply let expire is also dead after its deadline.</P>
  </>
);

const HowItWorks = () => (
  <>
    <ArchitectureFigure />
    <Steps items={[
      { title: 'You sign', body: <P>Your browser signs an order with the ML-DSA key. The key never leaves the browser.</P> },
      { title: 'It is delivered', body: <P>The order goes to the relayer feed, the Starknet ledger, or straight to the vault from your wallet.</P> },
      { title: 'A relayer submits', body: <P>Any relayer can submit it and pays gas.</P> },
      { title: 'The vault verifies', body: <P>The vault checks the signature, the nonce, the deadline and the fee cap, then moves balances.</P> },
    ]} />
    <P>There is no operator in the middle. A relayer can refuse to submit your order, but it cannot change it, redirect it or spend it.</P>
  </>
);

const Fees = () => (
  <>
    <FeeFigure />
    <Table head={['Fee', 'Amount', 'Paid by', 'Goes to']} rows={[
      ['Pool fee', '1% of the gross output of a pool swap', 'The swapper', '10% creator, 70% liquidity providers, 20% treasury'],
      ['Relayer fee', 'Network gas + 20%, plus 0.2% of the order amount (the contract accepts up to 1%)', "The order's account", 'The relayer that submits it'],
      ['Gas', 'Network price', 'The relayer, or your wallet if you submit', 'The chain'],
    ]} />
    <P>The treasury address is fixed in the contract at deployment and cannot be changed. The current treasury is <code>{TREASURY}</code>.</P>
  </>
);

const Chains = () => (
  <>
    <P>The vault runs on EVM chains that support the Cancun opcodes and have the standard CREATE2 proxy at <code>0x4e59…956C</code>. The app lists the supported chains and checks each one before you deploy.</P>
    <H2>Switching a chain on</H2>
    <P>The vault is deployed through a CREATE2 proxy, so it lands at the same address on every chain: <code>{VAULT}</code>. If a chain shows as not deployed, anyone can deploy it from the app with their own wallet and gas. After that it is live for everyone.</P>
    <Callout kind="note">All chains use public RPC endpoints.</Callout>
  </>
);

const Relayers = () => (
  <>
    <P>A relayer reads signed orders and submits the ones that pay enough. It earns the fee in the order and spends gas to submit.</P>
    <UL>
      <li>Two ways to do it: open the Feed in the app and execute an order from your own wallet, or run the relayer bot that does it around the clock.</li>
      <li>Permissionless: no registration and no stake.</li>
      <li>It can only submit orders exactly as signed.</li>
      <li>Revenue depends on order flow and gas costs. Fees can be lower than gas on busy chains.</li>
    </UL>
    <P>The bot is in the <A to="https://github.com/nullpoolscom/nullpools-relayer">relayer repository</A>. See <A to="/docs/operate">Run it yourself</A>.</P>
  </>
);

const Ledger = () => (
  <>
    <P>The Starknet ledger is a small Cairo contract. It stores signed orders so relayers on any chain can read them from one public place. It never holds user funds.</P>
    <UL>
      <li>It is optional. The relayer feed works without it.</li>
      <li>Nullpools posts feed orders to it from its own wallet, so your wallet never appears.</li>
      <li>It is a mailbox: execution still happens only in the vault.</li>
    </UL>
  </>
);

const Contracts = () => (
  <>
    <Table head={['Item', 'Value']} rows={[
      ['Vault (every chain)', <code key="v">{VAULT}</code>],
      ['Treasury (immutable)', <code key="t">{TREASURY}</code>],
      ['CREATE2 proxy', <code key="p">0x4e59b44847b379578588920cA78FbF26c0B4956C</code>],
    ]} />
    <H2>Main functions</H2>
    <Table head={['Function', 'Who calls it']} rows={[
      [<code key="1">deposit</code>, 'Anyone'],
      [<code key="2">withdraw, swap, swapPool</code>, 'Anyone, with a signed order'],
      [<code key="3">createMarket, addLiquidity, removeLiquidity</code>, 'Anyone, with a signed order'],
      [<code key="4">claimFees, cancelNonce</code>, 'Anyone, with a signed order'],
      [<code key="5">claimTreasury</code>, 'Anyone; pays the treasury'],
    ]} />
    <H2>Events</H2>
    <P><code>Deposited</code>, <code>Withdrawn</code>, <code>Swapped</code>, <code>MarketCreated</code>, <code>LiquidityAdded</code>, <code>LiquidityRemoved</code>, <code>PoolSwapped</code>, <code>FeesClaimed</code>, <code>TreasuryClaimed</code>, <code>RelayerPaid</code>, <code>KeyRegistered</code>, <code>NonceCancelled</code>.</P>
    <P>Source: <A to="https://github.com/nullpoolscom/nullpools-evm">nullpools-evm</A>.</P>
  </>
);

const Privacy = () => (
  <>
    <PrivacyFigure />
    <Split
      left={{ title: 'What the private route can do', items: ['Break the on-chain link between your wallet and your account.', 'Let you withdraw to an address with no history with your wallet.', 'Keep your signing key out of any wallet.'] }}
      right={{ title: 'What stays public', items: ['Deposits, withdrawals and vault balances.', 'Every event, including the depositor address on direct deposits.', 'That an account exists and what it holds and trades.', 'Amounts and addresses an exchange sees.'] }}
    />
    <Callout kind="warn">Nullpools is not anonymous. If you deposit directly from your wallet, or post orders through a wallet, that wallet is linked to the account.</Callout>
  </>
);

const Security = () => (
  <>
    <Unaudited />
    <H2>What you trust</H2>
    <UL>
      <li><b>The vault code.</b> It is immutable. A bug cannot be patched, and there is no pause.</li>
      <li><b>The ML-DSA verifier.</b> A third-party Solidity verifier checks signatures on-chain.</li>
      <li><b>Your device.</b> The key lives in your browser. Malware or a leaked recovery phrase loses the account.</li>
      <li><b>Token issuers.</b> An issuer can freeze balances held by the vault.</li>
      <li><b>Exchanges,</b> for the private route.</li>
    </UL>
    <H2>Known limits</H2>
    <UL>
      <li>Relayers can censor by not submitting an order. Use another relayer or submit it yourself.</li>
      <li>The treasury address cannot be changed after deployment.</li>
      <li>Signatures are large, so orders cost more gas than usual.</li>
    </UL>
    <P>Report a vulnerability through the <A to="https://github.com/nullpoolscom">organization on GitHub</A>.</P>
  </>
);

const Operate = () => (
  <>
    <H2>Contracts</H2>
    <OL>
      <li>Clone <A to="https://github.com/nullpoolscom/nullpools-evm">nullpools-evm</A> and run its tests.</li>
      <li>Check your chains with <code>node deploy/check-chains.mjs</code>.</li>
      <li>Deploy through the app, or with your own script and key.</li>
    </OL>
    <H2>Web app</H2>
    <Code>{`VITE_VAULT_ADDRESS=${VAULT}
VITE_REOWN_PROJECT_ID=<your project id>`}</Code>
    <H2>Relayer</H2>
    <P>To run the relayer bot, use a funded key on each chain you serve. Keep that key separate from anything else you own. To relay by hand, you only need a wallet with gas: open the Feed and execute an order.</P>
    <Callout kind="warn">Never commit private keys or API keys. Rotate any key that was ever pasted into a chat or an issue.</Callout>
  </>
);

const Faq = () => (
  <>
    <H3>Is Nullpools anonymous?</H3>
    <P>No. Deposits, withdrawals and balances are public. The private route breaks the link between your wallet and your account, nothing more.</P>
    <H3>Is it audited?</H3>
    <P><em>contract not audited yet, try with small amounts first</em></P>
    <H3>Who controls the vault?</H3>
    <P>Nobody. It has no owner, proxy or pause. The treasury address is fixed at deployment.</P>
    <H3>What if I lose my recovery words?</H3>
    <P>The funds cannot be recovered. Nobody can reset an account.</P>
    <H3>What if no relayer picks up my order?</H3>
    <P>It expires at its deadline and nothing moves. You can submit it yourself or cancel it.</P>
    <H3>Why are fees taken from my balance?</H3>
    <P>The relayer pays gas up front, and the fee you signed repays it.</P>
  </>
);

export const BODIES: Record<string, ComponentType> = {
  introduction: Introduction, 'quick-start': QuickStart, concepts: Concepts, account: Account, deposit: Deposit,
  'private-route': PrivateRoute, swap: Swap, markets: Markets, withdraw: Withdraw, orders: Orders,
  'how-it-works': HowItWorks, fees: Fees, chains: Chains, relayers: Relayers, ledger: Ledger, contracts: Contracts,
  privacy: Privacy, security: Security, operate: Operate, faq: Faq,
};
