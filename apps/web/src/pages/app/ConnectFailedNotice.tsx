import { useState } from 'react';
import { walletAddChainParams } from '../../lib/evmChains';

const ROBINHOOD = 4663;

type Eip1193 = { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };

/**
 * Shown when a wallet refuses to connect. Some wallets (MetaMask included) refuse while they do not know Robinhood
 * Chain, so the notice offers to add it. It sits above the wallet modal and does nothing until the user taps the button.
 */
export default function ConnectFailedNotice({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function addChain() {
    const params = walletAddChainParams(ROBINHOOD);
    const provider = (window as unknown as { ethereum?: Eip1193 }).ethereum;
    if (!params || !provider) {
      setResult('No browser wallet was found. Add Robinhood Chain in your wallet by hand: chain id 4663, RPC https://rpc.mainnet.chain.robinhood.com, symbol ETH.');
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      await provider.request({ method: 'wallet_addEthereumChain', params: [params] });
      setResult('Robinhood Chain is in your wallet. Close this notice and connect again.');
    } catch (error) {
      const code = (error as { code?: number } | null)?.code;
      setResult(code === 4001 ? 'You declined adding the chain. Connect again after you add it.' : 'The wallet did not add the chain. Add it by hand: chain id 4663, RPC https://rpc.mainnet.chain.robinhood.com, symbol ETH.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="alert" style={{ position: 'fixed', top: 16, left: 0, right: 0, zIndex: 10001, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none' }}>
      <div className="np-paper" style={{ maxWidth: 460, width: '100%', pointerEvents: 'auto' }}>
        <h3>Your wallet declined the connection</h3>
        <p className="np-paper-sub">Some wallets, MetaMask among them, refuse to connect until they know Robinhood Chain. Add it, then connect again.</p>
        <button type="button" className="np-paper-btn" disabled={busy} onClick={() => void addChain()}>{busy ? 'Check your wallet…' : 'Add Robinhood Chain'}</button>
        <button type="button" className="np-paper-btn np-paper-ghost" onClick={onClose}>Close</button>
        {result && <div className="np-paper-error">{result}</div>}
      </div>
    </div>
  );
}
