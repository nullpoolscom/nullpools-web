import { useState } from 'react';
import { Info } from 'lucide-react';
import { Arrow, Reveal, SectionHead } from './LandingPage';
import { Chip, CtaSection, PageHero, PageShell, Split } from './infokit';

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 2 : 0 })}`;

export default function FeesPage() {
  const [amount, setAmount] = useState(10000);
  const swapFee = amount * 0.01;
  const shares = [
    { k: 'c1', name: 'Pool creator', pct: 0.5, v: amount * 0.005 },
    { k: 'c2', name: 'Liquidity providers', pct: 0.3, v: amount * 0.003 },
    { k: 'c3', name: 'Treasury', pct: 0.2, v: amount * 0.002 },
  ];

  return (
    <PageShell title="Fees">
      <PageHero
        id="fe-title"
        line1="Two fees."
        line2="Both visible before you sign."
        text="There is a swap fee that pays the people behind a pool, and a relayer fee that pays whoever sends your order. You see both, and the relayer fee is locked into your signature."
        actions={<><a className="btn btn-glow" href="/app">Launch a market <Arrow /></a><a className="btn btn-ghost" href="/become-relayer">Earn as a relayer</a></>}
      >
        <Reveal delay={460} className="ip-two ip-wide">
          <div className="ip-card is-hot">
            <Chip tone="orange">swap fee</Chip>
            <b style={{ fontSize: 'clamp(40px, 5vw, 64px)', fontWeight: 500, letterSpacing: '-.04em' }}>1%</b>
            <p className="ip-fine" style={{ fontSize: 14 }}>of the swap output, split 0.5% creator, 0.3% liquidity providers and 0.2% treasury.</p>
          </div>
          <div className="ip-card">
            <Chip>relayer fee</Chip>
            <b style={{ fontSize: 'clamp(40px, 5vw, 64px)', fontWeight: 500, letterSpacing: '-.04em' }}>0.1% <small style={{ fontSize: 18, color: '#8fa08f', fontWeight: 400 }}>default, 1% max</small></b>
            <p className="ip-fine" style={{ fontSize: 14 }}>of the amount sold. You choose it and sign it into the order. The pool never lets it go above 1%.</p>
          </div>
        </Reveal>
      </PageHero>

      <section className="section" aria-labelledby="fe-calc">
        <SectionHead title={<span id="fe-calc">Try your own swap.</span>}>
          Move the slider to see where the money goes. It is an illustration, using the amount you pick as both the amount sold and the value of the output.
        </SectionHead>
        <Reveal className="ip-calc ip-wide">
          <div className="ip-calc-input">
            <label htmlFor="fe-amount">Swap size</label>
            <div className="ip-amount">{usd(amount)}<small>USD</small></div>
            <input id="fe-amount" type="range" min={100} max={100000} step={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
          </div>

          <div>
            <p className="ip-fine" style={{ marginBottom: 10 }}>Swap fee, {usd(swapFee)} in total</p>
            <div className="ip-splitbar" aria-hidden="true">{shares.map((s) => <span key={s.k} className={s.k} style={{ width: `${s.pct * 100}%` }} />)}</div>
          </div>
          <div className="ip-legend">
            {shares.map((s) => (
              <div key={s.k}>
                <small><i style={{ background: s.k === 'c1' ? '#ff812c' : s.k === 'c2' ? '#3fae5f' : '#b8d3b8' }} />{s.name} · {s.pct}%</small>
                <b>{usd(s.v)}</b>
              </div>
            ))}
          </div>

          <div>
            <p className="ip-fine" style={{ marginBottom: 10 }}>Relayer fee, your choice</p>
            <div className="ip-feeopts">
              <div className="ip-feeopt is-default"><small>Default</small><b>0.1%</b><span>{usd(amount * 0.001)}</span></div>
              <div className="ip-feeopt"><small>Faster pick-up</small><b>0.3%</b><span>{usd(amount * 0.003)}</span></div>
              <div className="ip-feeopt is-cap"><small>Vault cap</small><b>1%</b><span>{usd(amount * 0.01)}</span></div>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="section" aria-labelledby="fe-swap">
        <SectionHead title={<span id="fe-swap">The swap fee.</span>} />
        <Split
          n="01 / SWAP FEE"
          title="One percent, three shares."
          visual={
            <div className="ip-card">
              <h4>Who gets what</h4>
              <dl className="ip-kv">
                <div><dt>Pool creator</dt><dd>0.5%</dd></div>
                <div><dt>Liquidity providers</dt><dd>0.3%</dd></div>
                <div><dt>Treasury</dt><dd>0.2%</dd></div>
                <div><dt>Total</dt><dd>1% of output</dd></div>
              </dl>
            </div>
          }
        >
          <p>On Nullpools pools, every swap pays 1% of the gross output. It is taken from what the swap produces, then split by the protocol rather than by the pool, so no pool can change its own share.</p>
          <ul>
            <li>The creator claims their 50% with a signed order. The treasury share is sent to a fixed address chosen at deployment. Liquidity providers do not claim anything: their 30% stays in the pool, so their shares are worth more over time.</li>
            <li>Anyone can read the split in the pool accounting.</li>
          </ul>
        </Split>
        <Reveal className="ip-note"><Info size={18} /><span>Status: the vault contract supports deposit, withdraw, swap, pool creation, liquidity and fee claims, and is covered by tests. The contracts are unaudited and not on mainnet yet.</span></Reveal>
      </section>

      <section className="section" aria-labelledby="fe-relay">
        <SectionHead title={<span id="fe-relay">The relayer fee.</span>} />
        <Split
          flip
          n="02 / RELAYER FEE"
          title="Signed inside your order."
          visual={
            <div className="ip-card is-hot">
              <h4>Why not a flat percentage</h4>
              <dl className="ip-kv">
                <div><dt>First action on a chain</dt><dd>about 5.8M gas</dd></div>
                <div><dt>Every action after</dt><dd>about 1.3M gas</dd></div>
              </dl>
              <p className="ip-fine">Checking an ML-DSA signature on chain is expensive. A flat 0.1% would not cover the gas on a small order, so you choose the fee and a relayer sends only when it is worth the gas.</p>
            </div>
          }
        >
          <p>The fee is part of what you sign, so a relayer cannot raise it. You choose 0.1%, 0.3% or 1% of the amount sold. A higher fee gets picked up faster when gas is high.</p>
          <ul>
            <li>The pool caps the fee at 1% and takes it from your own balance.</li>
            <li>Relayers send an order only when the fee is at least 110% of the gas cost, so a fee that is too small simply waits.</li>
            <li>If nobody picks it up, you can raise the fee on a new order, or send it yourself.</li>
          </ul>
        </Split>
      </section>

      <section className="section" aria-labelledby="fe-gas">
        <SectionHead title={<span id="fe-gas">Who pays gas.</span>} />
        <div className="ip-wide ip-table-wrap">
          <table className="ip-table">
            <thead><tr><th>Action</th><th>Gas paid by</th><th>How it is covered</th></tr></thead>
            <tbody>
              <tr><td>Deposit</td><td>You, from your wallet</td><td>Normal transaction fee on the chain</td></tr>
              <tr><td>Swap or withdraw through a relayer</td><td>The relayer</td><td>The relayer fee you signed</td></tr>
              <tr><td>Post an order to the Starknet ledger</td><td>You, in a little STRK</td><td>Normal transaction fee on Starknet</td></tr>
              <tr><td>Send it yourself</td><td>You, from your EVM wallet</td><td>Normal transaction fee on the chain</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <CtaSection id="fe-cta" title="Run the numbers on your own order." text="The app shows the fee you are signing before you sign it.">
        <a className="btn btn-glow" href="/app">Open the app <Arrow /></a>
        <a className="btn btn-ghost" href="/protocol-flow">See the protocol flow</a>
      </CtaSection>
    </PageShell>
  );
}
