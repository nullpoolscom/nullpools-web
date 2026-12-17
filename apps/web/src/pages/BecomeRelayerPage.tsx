import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Eye, Fuel, Lock, Play, Send, Server, ShieldCheck, Wallet, X } from 'lucide-react';
import { activeEvmChains } from '../lib/evmChains';
import { useScrollEffects } from '@/hooks/use-scroll-effects';
import { Arrow, Footer, HeroScene, Navbar, Reveal, SectionHead } from './LandingPage';
import './landing.css';
import './relayer-page.css';

const repo = 'https://github.com/nullpoolscom/nullpools-relayer';

const setup = `git clone ${repo} && cd nullpools-relayer
cp .env.example .env     # fill RELAYER_PRIVATE_KEY, CHAINS, VAULT_ADDRESS, API_URL
pnpm install
set -a; . ./.env; set +a
pnpm start`;

const docker = 'docker build -t nullpools-relayer . && docker run -d --restart unless-stopped --env-file .env nullpools-relayer';

const settings: [string, string][] = [
  ['RELAYER_PRIVATE_KEY', 'The wallet key. It stays on your server and is never entered on a website.'],
  ['CHAINS', 'Which chains you serve, as a comma list.'],
  ['VAULT_ADDRESS', 'The vault address, the same on every chain.'],
  ['API_URL', 'The order feed API.'],
  ['POLL_SECONDS', 'How often to look for orders. Default 5.'],
  ['RPC_URL_<chainId>', 'Use your own RPC for a chain. Public RPCs are the default.'],
  ['TOKEN_MIN_FEE', 'Optional. A fixed smallest fee for an ERC-20, instead of pricing it from the market.'],
  ['ACCEPT_UNPRICED_TOKENS', 'Optional. Set to 1 to also take orders paid in a token with no market price. You carry the gas risk.'],
  ['LEDGER_ADDRESS', 'Optional. Also read orders from the Starknet ledger, read only.'],
  ['HEARTBEAT', 'Optional. Set to 0 to stay off the public list of ready relayers. It is on by default.'],
];

const steps: { Icon: typeof Eye; title: string; text: string; skip: string }[] = [
  { Icon: Eye, title: 'Read', text: 'Open the signed-order Feed. The bot can also read the Starknet ledger over a public RPC.', skip: 'Expired, cancelled or already executed orders are dropped.' },
  { Icon: ShieldCheck, title: 'Check', text: 'The vault verifies the ML-DSA signature. The bot also checks it itself when an order comes from the ledger.', skip: 'Orders reserved for another relayer are skipped.' },
  { Icon: Play, title: 'Simulate', text: 'The Feed dry-runs the transaction against the vault and shows its real gas before your wallet is asked.', skip: 'If the simulation fails, nothing is sent.' },
  { Icon: Send, title: 'Send', text: 'Execute it from your own wallet when the signed fee beats the gas cost. The fee reaches your wallet in the same transaction.', skip: 'Fee below the gas cost? Skipped, no transaction.' },
];

const locked = ['Chain', 'Vault address', 'Token', 'Amount', 'Destination or swap route', 'Minimum output', 'Relayer fee', 'Nonce', 'Deadline'];

const risks = [
  'Other relayers can race you for the same order on chains with a public mempool.',
  'Your IP address is visible to the RPC and to the order feed.',
  'In the Feed you pay gas up front. The page dry-runs first, but a transaction that loses a race can still cost gas.',
  'Running the bot: if its gas runs out on a chain, it stops serving that chain until you top it up.',
  'An order that keeps being skipped usually has a fee that is too small for current gas.',
  'Running the bot: keep only a little gas in its wallet. It is a hot key on your server. (contract not audited yet, try with small amounts first)',
];

function Window({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rp-window">
      <div className="rp-window-bar"><i /><i /><i /><span>{title}</span></div>
      <pre>{children}</pre>
    </div>
  );
}

function FlowNode({ label, sub, hot, children }: { label: string; sub: string; hot?: boolean; children: ReactNode }) {
  return (
    <div className={`rp-node${hot ? ' is-hot' : ''}`}>
      <span className="rp-node-ico">{children}</span>
      <b>{label}</b>
      <small>{sub}</small>
    </div>
  );
}

function Link() {
  return <span className="rp-link" aria-hidden="true"><i /></span>;
}

/** Splits the chains into `rows` rows with the same count and nearly the same total name length, so every row ends up the same width. */
function balancedRows<T extends { id: number | string; name: string }>(list: readonly T[], rows: number): T[][] {
  const per = Math.ceil(list.length / rows);
  const out: T[][] = Array.from({ length: rows }, () => []);
  const order = list.map((c, i) => ({ c, i })).sort((a, b) => b.c.name.length - a.c.name.length || a.i - b.i);
  // snake order: 0..n-1, n-1..0, so the longest names are spread over all rows
  order.forEach(({ c }, k) => {
    const lap = Math.floor(k / rows);
    let r = lap % 2 === 0 ? k % rows : rows - 1 - (k % rows);
    while (out[r].length >= per) r = (r + 1) % rows;
    out[r].push(c);
  });
  const rank = new Map(list.map((c, i) => [c.id, i]));
  return out.map((row) => row.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)));
}

interface ReadyRelayer { address: string; chainIds: number[]; lastSeen: number }

const chainName = new Map(activeEvmChains.map((c) => [c.chainId, c.name]));
const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** Relayers that sent a signed heartbeat in the last minute. Refreshes every 20 seconds. */
function ReadyRelayers() {
  const [list, setList] = useState<ReadyRelayer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/relayers');
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { relayers: ReadyRelayer[] };
        if (alive) { setList(body.relayers); setFailed(false); setNow(Math.floor(Date.now() / 1000)); }
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const t = window.setInterval(load, 20_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);

  if (failed && !list) return <p className="rp-live-empty">The list could not be loaded right now.</p>;
  if (!list) return <p className="rp-live-empty">Loading…</p>;
  if (!list.length) return <p className="rp-live-empty">No relayer bot is online right now. Orders wait in the Feed until someone executes them.</p>;
  return (
    <ul className="rp-live" aria-label="Ready relayers">
      {list.map((r) => {
        const names = r.chainIds.map((id) => chainName.get(id) ?? `Chain ${id}`);
        const shown = names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
        return (
          <li key={r.address}>
            <span className="rp-live-dot" aria-hidden="true" />
            <div>
              <b>{shortAddr(r.address)}</b>
              <small>{shown}</small>
            </div>
            <em>{Math.max(0, now - r.lastSeen)}s ago</em>
          </li>
        );
      })}
    </ul>
  );
}

export default function BecomeRelayerPage() {
  useScrollEffects();
  const [copied, setCopied] = useState('');
  const copy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(id);
    window.setTimeout(() => setCopied(''), 1400);
  };

  useEffect(() => {
    document.documentElement.classList.add('theme-landing');
    const prev = document.title;
    document.title = 'Become a relayer';
    window.scrollTo(0, 0);
    return () => { document.documentElement.classList.remove('theme-landing'); document.title = prev; };
  }, []);

  return (
    <main className="landing rp" id="top">
      <div className="progress-bar" aria-hidden="true" />
      <Navbar home="/" />

      <section className="rp-hero" aria-labelledby="rp-title">
        <HeroScene cards={false} />
        <div className="rp-hero-copy">
          <Reveal delay={100}><h1 id="rp-title">Be a relayer. <span className="hero-line2">Earn on every action.</span></h1></Reveal>
          <Reveal delay={220}>
            <p>A relayer carries signed orders to the vault and keeps the fee the user signed. There is no server to run and nobody to ask: open the Feed, pick an order and execute it from your own wallet. Want it on autopilot? Run the relayer bot.</p>
          </Reveal>
          <Reveal delay={340} className="hero-actions">
            <a className="btn btn-glow" href="/app#feed" data-testid="link-rp-setup">Open the Feed <Arrow /></a>
            <a className="btn btn-ghost" href={repo} target="_blank" rel="noreferrer" data-testid="link-rp-repo">View the relayer code</a>
          </Reveal>
        </div>
        <Reveal delay={460} className="rp-flow" >
          <FlowNode label="Trader signs" sub="ML-DSA order, with a fee inside"><Lock size={20} /></FlowNode>
          <Link />
          <FlowNode label="Feed" sub="Public, holds no funds"><Server size={20} /></FlowNode>
          <Link />
          <FlowNode label="You, the relayer" sub="Simulate, then send" hot><Send size={20} /></FlowNode>
          <Link />
          <FlowNode label="Vault pays out" sub="Fee comes to your wallet"><Wallet size={20} /></FlowNode>
        </Reveal>
      </section>

      <section className="section" aria-labelledby="rp-ways">
        <SectionHead title={<span id="rp-ways">Two ways to relay.</span>}>
          Both earn the same fee. Pick the one that fits how much you want to run.
        </SectionHead>
        <div className="rp-ways">
          <Reveal className="rp-panel"><Wallet size={22} /><h3>From the Feed</h3><p>No server and no setup file. Connect a wallet with gas on the chain, open the Feed and press Execute on an order that pays more than its gas. The page shows the real gas first, and if another relayer got there before you, nothing is sent.</p><a className="btn btn-glow" href="/app#feed">Open the Feed <Arrow /></a></Reveal>
          <Reveal delay={90} className="rp-panel"><Server size={22} /><h3>With the relayer bot</h3><p>A program that stays on. It reads the Feed and the Starknet ledger, prices the fee, simulates and sends on its own, on every chain you give it. Setup is further down this page.</p><a className="btn btn-ghost" href="#start">Jump to setup</a></Reveal>
        </div>
      </section>

      <section className="section" aria-labelledby="rp-job">
        <SectionHead title={<span id="rp-job">What your relayer does with every order.</span>}>
          The steps are the same whether you press Execute in the Feed or let the bot run. A relayer never sends a transaction it expects to lose money on.
        </SectionHead>
        <div className="rp-steps">
          {steps.map(({ Icon, title, text, skip }, i) => (
            <Reveal key={title} delay={i * 90} className="rp-step">
              <span className="rp-step-n">0{i + 1}</span>
              <span className="rp-step-ico"><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
              <em><X size={13} />{skip}</em>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="rp-earn">
        <SectionHead title={<span id="rp-earn">How you get paid.</span>}>
          Every trader signs a relayer fee into their own order: the network gas with a 20% margin, plus 0.2% of the amount. A token with no market price pays a flat 0.25%. You earn that fee, minus gas, paid in the same transaction. The vault never accepts a fee above 1%.
        </SectionHead>
        <div className="rp-earn">
          <Reveal className="rp-panel">
            <h3>Fee the trader signs</h3>
            <p className="muted">Network gas + 20%, plus 0.2% of the order amount.</p>
            <div className="rp-bars">
              {[['Gas + 0.2%', 'In the app', 25], ['1%', 'Vault cap', 100]].map(([v, tag, h]) => (
                <div key={String(v)} className="rp-bar"><span style={{ height: `${h}%` }} /><b>{v}</b><small>{tag}</small></div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={120} className="rp-panel">
            <h3>When you send</h3>
            <p className="muted">Your relayer only sends when the fee clears the gas bar.</p>
            <div className="rp-gauge" aria-label="Fee must cover the gas cost">
              <div className="rp-gauge-row"><small>Gas cost</small><div><span style={{ width: '60%' }} /></div></div>
              <div className="rp-gauge-row"><small>Signed fee</small><div className="is-fee"><span style={{ width: '82%' }} /><u style={{ left: '66%' }}><em>gas cost</em></u></div></div>
              <p className="rp-gauge-note"><Fuel size={14} />The signed fee must cover the gas cost, which already includes a 20% margin. ERC-20 fees are priced from DexScreener and GeckoTerminal. A token with no market price is skipped unless you allow it.</p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section" aria-labelledby="rp-trust">
        <SectionHead title={<span id="rp-trust">You carry orders. You can't change them.</span>}>
          Everything that matters is locked inside the user's signature. A relayer only chooses when to send.
        </SectionHead>
        <div className="rp-trust">
          <Reveal className="rp-order">
            <div className="rp-order-head"><b>Signed order</b><span>ML-DSA</span></div>
            <ul>{locked.map((f) => <li key={f}><Lock size={13} />{f}</li>)}</ul>
          </Reveal>
          <Reveal delay={120} className="rp-can">
            <div className="rp-can-col">
              <h3>You decide</h3>
              <ul>
                <li>Which orders are worth the gas</li>
                <li>Which chain to work on</li>
                <li>Which fee tokens to accept</li>
                <li>Whether to press Execute yourself or run a bot</li>
              </ul>
            </div>
            <div className="rp-can-col is-no">
              <h3>You can never</h3>
              <ul>
                <li><X size={14} />Redirect a withdrawal</li>
                <li><X size={14} />Raise the fee</li>
                <li><X size={14} />Sign for a user</li>
                <li><X size={14} />Hold a user's funds</li>
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section" aria-labelledby="rp-need">
        <SectionHead title={<span id="rp-need">What you need.</span>}>To execute from the Feed, a wallet with gas on that chain is enough. The bot below also needs a machine that stays on.</SectionHead>
        <div className="rp-need">
          <Reveal className="rp-panel"><Server size={22} /><h3>A machine that stays on</h3><p>Only for the bot. It runs 24/7 on Node 22 or in Docker.</p></Reveal>
          <Reveal delay={90} className="rp-panel"><Wallet size={22} /><h3>A fresh wallet</h3><p>Used only for this, holding only gas money. The bot keeps its key on your server.</p></Reveal>
          <Reveal delay={180} className="rp-panel"><Fuel size={22} /><h3>Gas on each chain</h3><p>Native gas on every chain you relay on. Fees arrive in the same transactions.</p></Reveal>
        </div>
        <Reveal className="rp-chains">
          <ul className="chain-logos" aria-label="Chains you can serve">
            {balancedRows(activeEvmChains, 5).map((row, i) => (
              <li className="chain-set" key={i}>
                <ul>
                  {row.map((c) => <li key={c.id}><img src={c.logo} alt="" width={22} height={22} />{c.name}</li>)}
                </ul>
              </li>
            ))}
          </ul>
          {/* phones: four rows that scroll without a break; the list is repeated once so the loop has no gap */}
          <div className="chain-marquee" aria-hidden="true">
            {balancedRows(activeEvmChains, 4).map((row, i) => (
              <div className={`chain-mrow${i % 2 ? ' rev' : ''}`} key={i} style={{ '--dur': `${[38, 46, 42, 50][i]}s` } as CSSProperties}>
                <div className="chain-mtrack">
                  {[0, 1].map((copy) => row.map((c) => <span className="chain-pill" key={`${copy}-${c.id}`}><img src={c.logo} alt="" width={22} height={22} />{c.name}</span>))}
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <section className="section" aria-labelledby="rp-live">
        <SectionHead title={<span id="rp-live">Relayer bots online now.</span>}>
          Each bot signs a heartbeat every 20 seconds. This lists the ones that did in the last minute. It shows the process is up, not that its wallet has gas. People who execute from the Feed by hand do not appear here.
        </SectionHead>
        <Reveal className="rp-panel"><ReadyRelayers /></Reveal>
      </section>

      <section className="section" id="start" aria-labelledby="rp-start">
        <SectionHead title={<span id="rp-start">Or run the bot in five commands.</span>}>
          Optional. For a relayer that watches the Feed and the ledger on its own, around the clock.
        </SectionHead>
        <div className="rp-start">
          <Reveal>
            <Window title="terminal">{setup}</Window>
            <button type="button" className="rp-copy" onClick={() => copy('setup', setup)}>{copied === 'setup' ? 'Copied' : 'Copy commands'}</button>
            <p className="rp-or">Prefer Docker?</p>
            <Window title="docker">{docker}</Window>
            <button type="button" className="rp-copy" onClick={() => copy('docker', docker)}>{copied === 'docker' ? 'Copied' : 'Copy command'}</button>
          </Reveal>
          <Reveal delay={120} className="rp-settings">
            <h3>Settings in .env</h3>
            <dl>
              {settings.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className="section" aria-labelledby="rp-risk">
        <SectionHead title={<span id="rp-risk">Know the risks first.</span>} />
        <Reveal className="rp-risks">
          <ul>{risks.map((r) => <li key={r}>{r}</li>)}</ul>
        </Reveal>
      </section>

      <section className="section cta" aria-labelledby="rp-cta">
        <SectionHead title={<span id="rp-cta">Ready to serve orders?</span>}>
          Open the Feed and execute your first order, or run the bot around the clock.
        </SectionHead>
        <Reveal className="hero-actions">
          <a className="btn btn-glow" href="/app#feed" data-testid="link-rp-cta">Open the Feed <Arrow /></a>
          <a className="btn btn-ghost" href={repo} target="_blank" rel="noreferrer">View the code</a>
        </Reveal>
      </section>

      <Footer home="/" />
    </main>
  );
}
