import { ArrowDownToLine, ArrowUpFromLine, Ban, Check, Clock, KeyRound, Landmark, PenLine, Radio, Send, UserRound, Wallet } from 'lucide-react';
import { Arrow, Reveal, SectionHead } from './LandingPage';
import { Chip, CtaSection, FlowLink, FlowNode, PageHero, PageShell, Split } from './infokit';

const settle = [
  'Recompute the digest from the order it received',
  'Verify the ML-DSA signature on chain',
  'Check chain, pool address, nonce, deadline and fee cap',
  'Swap through the route you signed',
  'Measure what arrived and reject it below your minimum',
  'Credit the result to your balance and pay the relayer fee',
];

export default function ProtocolFlowPage() {
  return (
    <PageShell title="Protocol flow">
      <PageHero
        id="pf-title"
        line1="Create an account, sign an order,"
        line2="settle a swap."
        text="Five steps, and only one of them needs an EVM wallet. Here is exactly what happens, what you sign and who does what."
        actions={<><a className="btn btn-glow" href="/app">Try the app <Arrow /></a><a className="btn btn-ghost" href="/architecture">How it is built</a></>}
      >
        <Reveal delay={460} className="rp-flow">
          <FlowNode label="Create" sub="24 words, offline"><KeyRound size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Deposit" sub="Wallet to pool"><ArrowDownToLine size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Sign" sub="In your browser" hot><PenLine size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Relay" sub="Any relayer sends it"><Send size={20} /></FlowNode>
          <FlowLink />
          <FlowNode label="Settle" sub="Pool checks and pays"><Landmark size={20} /></FlowNode>
        </Reveal>
      </PageHero>

      <section className="section" aria-labelledby="pf-steps">
        <SectionHead title={<span id="pf-steps">Every step, in order.</span>} />

        <Split
          n="01 / CREATE"
          title="Make an account offline."
          visual={
            <div className="ip-card is-dashed">
              <h4>Create your account</h4>
              <ol className="ip-list" style={{ listStyle: 'none', padding: 0 }}>
                <li><b>1</b>Turn off Wi-Fi and mobile data</li>
                <li><b>2</b>Generate 24 words and write them on paper</li>
                <li><b>3</b>Type the three random words the page asks for</li>
                <li><b>4</b>Choose a passphrase of 8 or more characters</li>
                <li><b>5</b>Go back online. You now have an account ID</li>
              </ol>
            </div>
          }
        >
          <p>The page is already loaded, so it keeps working with no internet. The button unlocks when the device is offline, so nothing can watch the words appear.</p>
          <ul>
            <li>The passphrase encrypts the key in this browser only.</li>
            <li>The account locks itself after 15 idle minutes.</li>
            <li>On a new browser, restore from the words. The page shows the ID before saving, so check it matches.</li>
            <li>Lost words mean lost funds. Nobody can recover them.</li>
          </ul>
        </Split>

        <Split
          flip
          n="02 / DEPOSIT"
          title="The only step that needs a wallet."
          visual={
            <div className="ip-card">
              <h4>Deposit</h4>
              <div className="rp-flow" style={{ width: '100%' }}>
                <FlowNode label="Your wallet" sub="Approve, then deposit"><Wallet size={20} /></FlowNode>
                <FlowLink />
                <FlowNode label="Shared pool" sub="Credits your account ID" hot><Landmark size={20} /></FlowNode>
              </div>
              <p className="ip-fine">After the deposit the wallet has no rights over the balance. Only your ML-DSA signature can move it.</p>
            </div>
          }
        >
          <p>Unlock your account, pick the chain, the token and the amount, then connect a wallet. ERC-20 tokens need an approval first. The pool credits the unlocked account.</p>
          <ul>
            <li>Never send tokens straight to the pool address. Native ETH is rejected and ERC-20 tokens would sit there with no credit.</li>
            <li>The deposit gas is paid by your own wallet.</li>
          </ul>
        </Split>

        <Split
          n="03 / SIGN"
          title="Choose, review, sign."
          visual={
            <div className="ip-card is-hot">
              <div className="rp-order-head" style={{ margin: 0 }}><b>Swap order</b><span>ML-DSA</span></div>
              <dl className="ip-kv">
                <div><dt>Quote</dt><dd>valid about 25 s</dd></div>
                <div><dt>Slippage</dt><dd>0.3% / 0.5% / 1%</dd></div>
                <div><dt>Relayer fee</dt><dd>Gas + 20%, plus 0.2%</dd></div>
                <div><dt>Expires</dt><dd>after 1 hour</dd></div>
              </dl>
              <h4>Send it by</h4>
              <ul className="ip-list">
                <li><Radio size={15} />Relayer feed<span>default</span></li>
                <li><Radio size={15} />Starknet ledger<span>needs Starknet wallet</span></li>
                <li><UserRound size={15} />Yourself<span>your EVM wallet, your gas</span></li>
              </ul>
            </div>
          }
        >
          <p>Pick what to sell and buy and get a quote. Choose your slippage. The relayer fee is the network gas plus 20%, plus 0.2% of the amount. The sidebar shows exactly what you are signing, and then your browser signs it with the ML-DSA key.</p>
          <ul>
            <li>The signature locks the chain, pool, token, amount, route, minimum output, relayer fee, nonce and deadline.</li>
            <li>The relayer fee is the network gas plus 20%, plus 0.2% of the amount sold. The vault never accepts more than 1%.</li>
          </ul>
        </Split>

        <Split
          flip
          n="04 / RELAY + SETTLE"
          title="The pool checks everything again."
          visual={
            <div className="ip-card">
              <h4>What the pool does with an order</h4>
              <ul className="ip-list">
                {settle.map((s, i) => <li key={s}><Check size={15} />{s}<span>0{i + 1}</span></li>)}
              </ul>
            </div>
          }
        >
          <p>A relayer sends your order and pays the gas. It earns the fee you signed. It trusts nothing: the pool re-computes everything from the order it receives, so a changed order simply fails.</p>
          <ul>
            <li>Every action gets its own transaction hash.</li>
            <li>The relayer cannot redirect funds, raise its fee or sign for you.</li>
          </ul>
        </Split>

        <Split
          n="05 / WITHDRAW"
          title="Out to any address."
          visual={
            <div className="ip-card">
              <div className="rp-flow" style={{ width: '100%' }}>
                <FlowNode label="Shared pool" sub="Your balance"><Landmark size={20} /></FlowNode>
                <FlowLink />
                <FlowNode label="Any address" sub="You choose it" hot><ArrowUpFromLine size={20} /></FlowNode>
              </div>
              <p className="ip-fine">Pick token, amount and destination, add the fee, review in the sidebar and sign. The relayer’s fee is taken from your balance on top of the amount.</p>
            </div>
          }
        >
          <p>Withdrawing is another signed order. The destination can be any address, and it is locked into your signature, so no relayer can send it somewhere else.</p>
        </Split>

        <Split
          flip
          n="06 / CANCEL OR SELF-RELAY"
          title="You always have an exit."
          visual={
            <div className="ip-two" style={{ gridTemplateColumns: '1fr' }}>
              <div className="ip-card is-dashed"><h4><Clock size={15} style={{ verticalAlign: '-2px' }} /> Orders expire after one hour</h4><p className="ip-fine">An expired order can never run.</p></div>
              <div className="ip-card is-dashed"><h4><Ban size={15} style={{ verticalAlign: '-2px' }} /> Cancel burns the nonce</h4><p className="ip-fine">Cancel on chain with an EVM wallet, or on the ledger with a Starknet wallet. The order can never run.</p></div>
              <div className="ip-card is-dashed"><h4><UserRound size={15} style={{ verticalAlign: '-2px' }} /> Run it yourself</h4><p className="ip-fine">If no relayer picks it up, execute it from your own wallet. Nobody can stop you.</p></div>
            </div>
          }
        >
          <p>If a relayer is slow, the fee is too small for current gas, or nobody is running, nothing is lost. Raise the fee, cancel, or send the order yourself.</p>
        </Split>
      </section>

      <section className="section" aria-labelledby="pf-paths">
        <SectionHead title={<span id="pf-paths">Three ways to deliver an order.</span>}>
          The signed order is the same in all three. Only the road to the pool changes.
        </SectionHead>
        <div className="ip-wide ip-table-wrap">
          <table className="ip-table">
            <thead><tr><th>Path</th><th>What you need</th><th>Who sends it</th><th>Good for</th></tr></thead>
            <tbody>
              <tr><td>Relayer feed</td><td>Nothing extra</td><td>Any relayer</td><td>The simple default</td></tr>
              <tr><td>Starknet ledger</td><td>A Starknet wallet and a little STRK</td><td>Any relayer, reading the ledger</td><td>A public mailbox that does not depend on one feed</td></tr>
              <tr><td>Yourself</td><td>An EVM wallet and gas</td><td>You</td><td>When no relayer picks it up</td></tr>
            </tbody>
          </table>
        </div>
        <Reveal className="ip-note"><Chip tone="orange">honest note</Chip><span>The fee and gas on the first action are higher because it also registers your key on that chain, about 5.8M gas against about 1.3M afterwards.</span></Reveal>
      </section>

      <CtaSection id="pf-cta" title="See what each step costs." text="Two fees, both written into the order before you sign it.">
        <a className="btn btn-glow" href="/fees">How fees work <Arrow /></a>
        <a className="btn btn-ghost" href="/become-relayer">Become a relayer</a>
      </CtaSection>
    </PageShell>
  );
}
