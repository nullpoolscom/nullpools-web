import { useEffect, useState } from 'react';
import { fetchTokenLookup, type TokenLookup, type TokenMarketInfo } from './dexscreener';

/** The lookup result for one token. `undefined` while loading, `null` when there is no address to look up. */
export function useTokenLookup(chainKey: string | undefined, address: string | null | undefined): TokenLookup | null | undefined {
  const [result, setResult] = useState<TokenLookup | null | undefined>(undefined);
  useEffect(() => {
    if (!chainKey || !address) { setResult(null); return; }
    let live = true;
    setResult(undefined);
    fetchTokenLookup(chainKey, address).then((v) => { if (live) setResult(v); });
    return () => { live = false; };
  }, [chainKey, address]);
  return result;
}

/** Market data for one token: `undefined` while loading, `null` when nothing was found, the call failed or there is no address. */
export function useTokenInfo(chainKey: string | undefined, address: string | null | undefined): TokenMarketInfo | null | undefined {
  const r = useTokenLookup(chainKey, address);
  if (r === undefined) return undefined;
  return r?.status === 'ok' ? r.info : null;
}
