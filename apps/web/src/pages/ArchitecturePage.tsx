import { BookOpen, FileCode2, Fingerprint, Hash, KeyRound, Landmark, Radio, Send, ShieldAlert, Smartphone, Wallet } from 'lucide-react';
import { activeEvmChains, starknetLedger } from '../lib/evmChains';
import { Arrow, Reveal, SectionHead } from './LandingPage';
import { Chip, CtaSection, FlowLink, FlowNode, PageHero, PageShell, Split } from './infokit';

const pieces: { Icon: typeof Wallet; name: string; text: string; funds: boolean }[] = [
  { Icon: KeyRound, name: 'Shadow account', text: 'A post-quantum ML-DSA key made from your 24 recovery words. Its ID is your address inside the vault. It is a key, not a wallet.', funds: false },
  { Icon: Landmark, name: 'Shared pool (vault)', text: 'One contract per EVM chain. No owner, no upgrade key, no pause. It keeps a balance for each account and token.', funds: true },
  { Icon: Send, name: 'Relayer', text: 'Anyone running the relayer program. It sends your signed order to the vault and pays gas, in return for the fee you signed.', funds: false },
  { Icon: Radio, name: 'Starknet ledger', text: 'A small Starknet contract where signed orders can be posted so any relayer can read them. A mailbox. It holds no funds.', funds: false },
  { Icon: Smartphone, name: 'Web app', text: 'Makes your key, signs orders in your browser and shows your balances. The private key never leaves the browser.', funds: false },
];

const limits = [
  'Balances in the vault are public. This is pseudonymous accounts, not untraceable accounts.',
  'The chains, the tokens and Uniswap stay classical. ML-DSA protects who may move funds, so this does not make funds quantum-proof on its own.',
  'The ML-DSA verifier is vendored research code from an open-source project.',
  'Token issuers with blacklists, such as USDC and USDT, can freeze the vault’s balance of their token.',
  'A chain opens once its vault is deployed. (contract not audited yet, try with small amounts first)',
];

export default function ArchitecturePage() {
  return (
    <PageShell title="Architecture">
      <PageHero
        id="ar-title"
        line1="Decentralized, ownerless"
        line2="shared pools on every chain."
        text="Money moves in exactly one place: the shared pool contract on each EVM chain. Your key, the relayers and the Starknet ledger only carry signed messages."
        actions={<><a className="btn btn-glow" href="/protocol-flow">See the protocol flow <Arrow /></a><a className="btn btn-ghost" href="/app">Launch a market</a></>}
      >
        <Reveal delay={460} className="ip-stack">
          <div className="ip-layer">
            <span className="rp-node-ico"><KeyRound size={20} /></span>
            <span className="ip-layer-text"><b>Your browser</b><small>Holds your ML-DSA key. Signs every order. Never sends the key anywhere.</small></span>
            <Chip tone="grey">no funds</Chip>
          </div>
          <div className="ip-drop">signed order</div>
          <div className="ip-layer">
            <span className="rp-node-ico"><Radio size={20} /></span>
            <span className="ip-layer-text"><b>Delivery</b><small>Relayer feed, Starknet ledger, or you send it yourself.</small></span>
            <Chip tone="grey">no funds</Chip>
          </div>
          <div className="ip-drop">any relayer picks it up</div>
          <div className="ip-layer">
            <span className="rp-node-ico"><Send size={20} /></span>
            <span className="ip-layer-text"><b>Relayer</b><small>Checks, simulates, pays gas and sends the transaction. Earns the fee you signed.</small></span>
            <Chip tone="grey">no funds</Chip>
          </div>
          <div className="ip-drop">transaction</div>
          <div className="ip-layer is-hot">
            <span className="rp-node-ico"><Landmark size={20} /></span>
            <span className="ip-layer-text">
              <b>Shared pool, one per chain</b>
              <small>Verifies the ML-DSA signature itself, then moves funds. No owner, no upgrade key.</small>
              <span className="ip-layer-chains">
                {[0, 1].map((row) => {
                  // two rows of equal length: the "more to come" chip counts as the last item
                  const half = Math.ceil((activeEvmChains.length + 1) / 2);
                  const list = row === 0 ? activeEvmChains.slice(0, half) : activeEvmChains.slice(half);
                  return (
                    <span className="ip-chain-row" key={row}>
                      {list.map((c) => <img key={c.id} src={c.logo} alt={c.name} title={c.name} />)}
                      {row === 1 && <em className="ip-chain-more">+ more chains to come</em>}
                    </span>
                  );
                })}
              </span>
            </span>
            <Chip tone="orange">funds live here</Chip>
          </div>
        </Reveal>
      </PageHero>

      <section className="section" aria-labelledby="ar-pieces">
        <SectionHead title={<span id="ar-pieces">The five pieces.</span>}>
          Only one of them ever holds money. The rest are keys and messages.
        </SectionHead>
        <div className="ip-pieces">
          {pieces.map(({ Icon, name, text, funds }, i) => (
            <Reveal key={name} delay={i * 70} className="ip-piece">
              <div className="ip-piece-top"><span className="rp-node-ico"><Icon size={20} /></span><Chip tone={funds ? 'orange' : 'grey'}>{funds ? 'holds funds' : 'no funds'}</Chip></div>
              <h3>{name}</h3>
              <p>{text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="ar-vault">
        <SectionHead title={<span id="ar-vault">The pool has no owner.</span>}>
          Its rules are fixed when it is deployed. Nobody can pause it, change it or take money out for you.
        </SectionHead>
        <Split
          n="01 / RULES"
          title="Fixed at deployment."
          visual={
            <div className="ip-card is-dashed">
              <h4>What the contract has</h4>
              <ul className="ip-list">
                <li><b>1</b>deposit<span>any token</span></li>
                <li><b>2</b>withdraw<span>needs your signature</span></li>
                <li><b>3</b>swap<span>needs your signature</span></li>
                <li><b>4</b>cancelNonce<span>needs your signature</span></li>
              </ul>
              <h4>What it does not have</h4>
              <ul className="ip-list is-no">
                <li><ShieldAlert size={15} />Owner or admin</li>
                <li><ShieldAlert size={15} />Proxy or upgrade key</li>
                <li><ShieldAlert size={15} />Pause switch</li>
              </ul>
            </div>
          }
        >
          <p>The only way to move funds is a valid ML-DSA signature from the account that owns them. The pool keeps a balance for every account and token, and the sum of all balances plus protocol-held fees always equals what the contract holds.</p>
          <ul>
            <li>Plain transfers to the pool do not work. Native ETH is rejected and ERC-20 tokens would be stuck without credit, so always use the app or <code>deposit(account, token, amount)</code>.</li>
            <li>A bug cannot be patched in place. New versions are new pools, and you choose whether to move.</li>
          </ul>
        </Split>
      </section>

      <section className="section" aria-labelledby="ar-key">
        <SectionHead title={<span id="ar-key">Your account is a key, not a wallet.</span>}>
          Twenty-four words make an ML-DSA key. The hash of that key is your account ID inside the pool, so nobody can claim an ID that is not theirs.
        </SectionHead>
        <Reveal className="rp-flow">
          <FlowNode label="24 words" sub="Standard recovery phrase"><BookOpen size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="32-byte seed" sub="Decoded from the words"><Hash size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Key pair" sub="Public key 1,312 bytes"><KeyRound size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Prepared key" sub="20,545-byte blob"><FileCode2 size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Account ID" sub="The blob’s own hash" hot><Fingerprint size={20} /></FlowNode>
        </Reveal>
        <div className="ip-two" style={{ marginTop: 28 }}>
          <Reveal className="ip-card">
            <h4>Signing and checking</h4>
            <dl className="ip-kv">
              <div><dt>Scheme</dt><dd>ML-DSA-44 (FIPS 204)</dd></div>
              <div><dt>Signature size</dt><dd>2,420 bytes</dd></div>
              <div><dt>Signed by</dt><dd>Your browser</dd></div>
              <div><dt>Checked by</dt><dd>The pool, on chain</dd></div>
            </dl>
          </Reveal>
          <Reveal delay={100} className="ip-card">
            <h4>What a signature locks in</h4>
            <ul className="ip-list">
              <li>Chain and pool address</li>
              <li>Token and amount</li>
              <li>Destination, or swap route and minimum output</li>
              <li>Relayer fee, nonce and deadline</li>
            </ul>
          </Reveal>
        </div>
        <Reveal className="ip-note"><Fingerprint size={18} /><span>Cost of the first action: it also registers your key on that chain, about 5.8M gas. Later actions cost about 1.3M gas. That is why the relayer fee is chosen by you and signed into the order.</span></Reveal>
      </section>

      <section className="section" aria-labelledby="ar-ledger">
        <SectionHead title={<span id="ar-ledger">Starknet is a mailbox.</span>}>
          The ledger carries orders so any relayer can read them. The pool never reads it, so a wrong or offline ledger cannot touch your funds.
        </SectionHead>
        <Reveal className="ip-card ip-wide" >
          <h4>Why Starknet?</h4>
          <p className="ip-why">Starknet’s proofs are built on hash functions, not elliptic curves, so the STARK math behind it is designed to hold up against quantum computers.</p>
          <p className="ip-why">Its accounts are smart contracts, so an account can check any signature scheme. Post-quantum accounts already run there, and StarkWare has signed an ML-DSA transaction on its test network. Nullpools uses ML-DSA too, so the two fit.</p>
        </Reveal>
        <div style={{ height: 24 }} />
        <div className="ip-wide ip-table-wrap">
          <table className="ip-table">
            <thead><tr><th>Part</th><th>Holds</th><th>Never holds</th></tr></thead>
            <tbody>
              <tr><td>Starknet ledger</td><td>Account directory, open orders, nonces, reported status</td><td>Funds or balances</td></tr>
              <tr><td>Shared pool</td><td>All deposits and per-account balances</td><td>Any trust in Starknet</td></tr>
              <tr><td>Relayer</td><td>Nothing between transactions</td><td>Custody, or the power to change an order</td></tr>
            </tbody>
          </table>
        </div>
        <div className="ip-two" style={{ marginTop: 24 }}>
          <Reveal className="ip-card">
            <h4>Why this is safe</h4>
            <ul className="ip-list">
              <li>The pool checks the signature, chain, pool address, nonce, deadline and fee cap itself.</li>
              <li>A forged or altered order fails on chain.</li>
              <li>If the ledger is offline you can send the order yourself.</li>
            </ul>
          </Reveal>
          <Reveal delay={100} className="ip-card">
            <h4>Status today</h4>
            <ul className="ip-list">
              <li>Cairo contract builds and passes 12 of 12 tests.</li>
              <li>Relayers read it over a public Starknet RPC and verify every signature.</li>
              <li>{starknetLedger.address ? 'Deployed on Starknet mainnet.' : 'Not deployed yet.'}</li>
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="section" aria-labelledby="ar-chains">
        <SectionHead title={<span id="ar-chains">{activeEvmChains.length} chains. One pool each.</span>}>
          Each chain has its own pool and pairs stay on one chain. Nothing crosses chains, so there is no bridge. Anyone can deploy the pool on a chain from their wallet and pay the one-time gas. One ML-DSA seed gives the same account ID everywhere.
        </SectionHead>
        <Reveal className="rp-chains">
          <ul className="chain-logos" aria-label="Supported chains">
            {activeEvmChains.map((c) => <li key={c.id}><img src={c.logo} alt="" width={22} height={22} />{c.name}</li>)}
          </ul>
        </Reveal>
      </section>

      <section className="section" aria-labelledby="ar-limits">
        <SectionHead title={<span id="ar-limits">Limits, stated plainly.</span>} />
        <Reveal className="rp-risks"><ul>{limits.map((l) => <li key={l}>{l}</li>)}</ul></Reveal>
      </section>

      <CtaSection id="ar-cta" title="Follow one order end to end." text="Create an account, sign an order, settle a swap. Step by step.">
        <a className="btn btn-glow" href="/protocol-flow">See the protocol flow <Arrow /></a>
        <a className="btn btn-ghost" href="/fees">How fees work</a>
      </CtaSection>
    </PageShell>
  );
}
