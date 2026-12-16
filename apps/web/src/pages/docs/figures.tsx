import type { ReactNode } from 'react';

const INK = '#0b140e', ORANGE = '#ff812c', GREEN = '#2f9e4f', LINE = '#b9c6b6', SOFT = '#eef3ec', MUTE = '#5d6c62';
const FONT = { fontFamily: 'Inter, sans-serif' } as const;

export function Fig({ caption, children, label }: { caption: string; children: ReactNode; label: string }) {
  return <figure className="dx-fig" role="img" aria-label={label}>{children}<figcaption>{caption}</figcaption></figure>;
}

function Box({ x, y, w, h, title, sub, tone = 'ink' }: { x: number; y: number; w: number; h: number; title: string; sub?: string; tone?: 'ink' | 'orange' | 'green' | 'soft' }) {
  const fill = { ink: INK, orange: '#fff1e6', green: '#e8f6ec', soft: '#fff' }[tone];
  const stroke = { ink: INK, orange: ORANGE, green: GREEN, soft: LINE }[tone];
  const text = tone === 'ink' ? '#fff' : INK;
  const subc = tone === 'ink' ? '#b9c6b6' : MUTE;
  return (
    <g style={FONT}>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={fill} stroke={stroke} strokeWidth={1.5} />
      <text x={x + w / 2} y={y + (sub ? h / 2 - 3 : h / 2 + 5)} textAnchor="middle" fontSize={14} fontWeight={650} fill={text}>{title}</text>
      {sub ? <text x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle" fontSize={11.5} fill={subc}>{sub}</text> : null}
    </g>
  );
}
function Arrow({ x1, y1, x2, y2, label, dash }: { x1: number; y1: number; x2: number; y2: number; label?: string; dash?: boolean }) {
  return (
    <g style={FONT}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={1.5} strokeDasharray={dash ? '5 4' : undefined} markerEnd="url(#dxa)" />
      {label ? <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} textAnchor="middle" fontSize={11.5} fill={MUTE}>{label}</text> : null}
    </g>
  );
}
const Defs = () => <defs><marker id="dxa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill={INK} /></marker></defs>;

/** You, an account, the vault, a relayer. */
export function OverviewFigure() {
  return (
    <Fig label="Diagram: your wallet funds an account in the vault; a relayer submits your signed orders" caption="Funds sit in one vault contract. Your account is a key, and signed orders move the funds.">
      <svg viewBox="0 0 720 250">
        <Defs />
        <Box x={5} y={30} w={175} h={64} title="Your wallet" sub="pays gas to deposit" tone="soft" />
        <Box x={5} y={150} w={175} h={64} title="Your account" sub="key kept in your browser" tone="green" />
        <Box x={275} y={80} w={170} h={90} title="Vault" sub="one contract per chain" tone="ink" />
        <Box x={540} y={30} w={175} h={64} title="Relayer" sub="submits orders, earns a fee" tone="orange" />
        <Box x={540} y={150} w={175} h={64} title="Your address" sub="receives withdrawals" tone="soft" />
        <Arrow x1={180} y1={62} x2={275} y2={105} label="deposit" />
        <Arrow x1={180} y1={182} x2={275} y2={145} label="signs orders" dash />
        <Arrow x1={540} y1={62} x2={445} y2={105} label="submits" />
        <Arrow x1={445} y1={145} x2={540} y2={182} label="withdraw" />
      </svg>
    </Fig>
  );
}

/** The four parts and what each one trusts. */
export function ArchitectureFigure() {
  return (
    <Fig label="Diagram: browser, relayer, vault contract, optional Starknet ledger" caption="Your browser signs. The vault checks the signature on-chain and moves funds. The ledger is optional.">
      <svg viewBox="0 0 720 230">
        <Defs />
        <Box x={10} y={80} w={150} h={70} title="Your browser" sub="keys, signing" tone="green" />
        <Box x={205} y={20} w={150} h={64} title="Relayer feed" sub="signed orders, off-chain" tone="orange" />
        <Box x={205} y={146} w={150} h={64} title="Starknet ledger" sub="optional public mailbox" tone="soft" />
        <Box x={400} y={80} w={150} h={70} title="Relayer" sub="submits, pays gas" tone="orange" />
        <Box x={585} y={80} w={125} h={70} title="Vault" sub="verifies ML-DSA" tone="ink" />
        <Arrow x1={160} y1={105} x2={205} y2={55} />
        <Arrow x1={160} y1={125} x2={205} y2={175} dash />
        <Arrow x1={355} y1={55} x2={400} y2={100} />
        <Arrow x1={355} y1={175} x2={400} y2={130} dash />
        <Arrow x1={550} y1={115} x2={585} y2={115} />
      </svg>
    </Fig>
  );
}

/** The three ways to deposit. */
export function DepositFigure() {
  return (
    <Fig label="Diagram: three deposit paths into the vault" caption="Three paths end in the same vault balance. Only the private route avoids a link to your wallet.">
      <svg viewBox="0 0 720 270">
        <Defs />
        <Box x={10} y={20} w={170} h={56} title="Your wallet" tone="soft" />
        <Box x={10} y={104} w={170} h={56} title="Any wallet or exchange" tone="soft" />
        <Box x={10} y={188} w={170} h={56} title="Your wallet" sub="funds the route" tone="soft" />
        <Box x={280} y={104} w={150} h={56} title="Deposit address" sub="per account and token" tone="orange" />
        <Box x={280} y={188} w={150} h={56} title="Route + fresh wallet" sub="private route" tone="orange" />
        <Box x={560} y={96} w={150} h={72} title="Vault" sub="credited to your account" tone="ink" />
        <Arrow x1={180} y1={48} x2={560} y2={118} label="direct deposit" />
        <Arrow x1={180} y1={132} x2={280} y2={132} />
        <Arrow x1={430} y1={132} x2={560} y2={132} label="sweep" />
        <Arrow x1={180} y1={216} x2={280} y2={216} />
        <Arrow x1={430} y1={216} x2={560} y2={156} />
      </svg>
    </Fig>
  );
}

/** Private route: legs and the one-time wallet. */
export function RouteFigure() {
  return (
    <Fig label="Diagram: funds travel through an exchange route to a one-time wallet, then into the vault" caption="The vault only ever sees a one-time wallet, not your own.">
      <svg viewBox="0 0 720 150">
        <Defs />
        <Box x={5} y={40} w={110} h={60} title="Your wallet" tone="soft" />
        <Box x={155} y={40} w={120} h={60} title="Exchange leg" sub="asset A to Starknet" tone="orange" />
        <Box x={315} y={40} w={120} h={60} title="Exchange leg" sub="Starknet to asset B" tone="orange" />
        <Box x={475} y={40} w={130} h={60} title="One-time wallet" tone="green" />
        <Box x={645} y={40} w={70} h={60} title="Vault" tone="ink" />
        <Arrow x1={115} y1={70} x2={155} y2={70} />
        <Arrow x1={275} y1={70} x2={315} y2={70} />
        <Arrow x1={435} y1={70} x2={475} y2={70} />
        <Arrow x1={605} y1={70} x2={645} y2={70} />
      </svg>
    </Fig>
  );
}

/** Fee split as three bars. */
export function FeeFigure() {
  const bars = [
    { label: 'Pool creator', pct: 50, color: GREEN },
    { label: 'Liquidity providers', pct: 30, color: INK },
    { label: 'Treasury', pct: 20, color: ORANGE },
  ];
  let x = 20;
  return (
    <Fig label="Bar: the 1% pool fee is split 50% creator, 30% liquidity providers, 20% treasury" caption="Each swap pays a 1% fee on the gross output. This is how that 1% is shared.">
      <svg viewBox="0 0 720 120" style={FONT}>
        {bars.map((b) => {
          const w = (680 * b.pct) / 100; const cur = x; x += w;
          return (
            <g key={b.label}>
              <rect x={cur} y={28} width={w - 4} height={42} rx={8} fill={b.color} />
              <text x={cur + (w - 4) / 2} y={54} textAnchor="middle" fontSize={15} fontWeight={650} fill="#fff">{b.pct}%</text>
              <text x={cur + (w - 4) / 2} y={96} textAnchor="middle" fontSize={12.5} fill={MUTE}>{b.label}</text>
            </g>
          );
        })}
      </svg>
    </Fig>
  );
}

/** Order lifecycle. */
export function OrderFigure() {
  return (
    <Fig label="Diagram: an order is signed, delivered, executed or expires, and can be cancelled" caption="An order does nothing until a relayer submits it. A cancel uses the same nonce.">
      <svg viewBox="0 0 720 140">
        <Defs />
        <Box x={5} y={40} w={115} h={60} title="Signed" sub="in your browser" tone="green" />
        <Box x={170} y={40} w={115} h={60} title="Delivered" sub="feed, ledger or wallet" tone="soft" />
        <Box x={335} y={40} w={115} h={60} title="Executed" sub="by any relayer" tone="ink" />
        <Box x={500} y={10} w={125} h={44} title="Expired" sub="deadline passed" tone="soft" />
        <Box x={500} y={84} w={125} h={44} title="Cancelled" sub="nonce spent" tone="orange" />
        <Arrow x1={120} y1={70} x2={170} y2={70} />
        <Arrow x1={285} y1={70} x2={335} y2={70} />
        <Arrow x1={285} y1={55} x2={500} y2={32} dash />
        <Arrow x1={285} y1={85} x2={500} y2={106} dash />
      </svg>
    </Fig>
  );
}

/** Key to account id. */
export function AccountFigure() {
  return (
    <Fig label="Diagram: recovery words become a seed, then an ML-DSA key, then an account id" caption="The account id is a hash of your public key. Anyone can compute it; only you can sign for it.">
      <svg viewBox="0 0 720 130">
        <Defs />
        <Box x={5} y={35} w={130} h={60} title="Recovery words" tone="soft" />
        <Box x={175} y={35} w={110} h={60} title="Seed" tone="green" />
        <Box x={325} y={35} w={140} h={60} title="ML-DSA-44 key" sub="FIPS 204" tone="orange" />
        <Box x={505} y={35} w={140} h={60} title="Account id" sub="keccak256 of the key" tone="ink" />
        <Arrow x1={135} y1={65} x2={175} y2={65} />
        <Arrow x1={285} y1={65} x2={325} y2={65} />
        <Arrow x1={465} y1={65} x2={505} y2={65} />
      </svg>
    </Fig>
  );
}

/** What is public and what is not. */
export function PrivacyFigure() {
  return (
    <Fig label="Diagram: your wallet and your account are not linked on-chain when you use the private route" caption="With the private route, nothing on-chain connects your wallet to your account.">
      <svg viewBox="0 0 720 140">
        <Defs />
        <Box x={20} y={40} w={150} h={60} title="Your wallet" tone="soft" />
        <Box x={550} y={40} w={150} h={60} title="Your account" tone="green" />
        <Box x={250} y={40} w={220} h={60} title="Exchange route" sub="breaks the link" tone="orange" />
        <Arrow x1={170} y1={70} x2={250} y2={70} />
        <Arrow x1={470} y1={70} x2={550} y2={70} />
        <line x1={170} y1={118} x2={550} y2={118} stroke={LINE} strokeWidth={1.5} strokeDasharray="3 5" />
        <text x={360} y={134} textAnchor="middle" fontSize={11.5} fill={MUTE} style={FONT}>no on-chain link</text>
      </svg>
    </Fig>
  );
}
export { SOFT };
