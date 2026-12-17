import { useEffect, useState } from 'react';
import { fetchTokenInfo, type TokenMarketInfo } from './dexscreener';

/** DexScreener data for one token. `undefined` while loading, `null` when nothing was found or there is no address. */
export function useTokenInfo(chainKey: string | undefined, address: string | null | undefined): TokenMarketInfo | null | undefined {
  const [info, setInfo] = useState<TokenMarketInfo | null | undefined>(undefined);
  useEffect(() => {
    if (!chainKey || !address) { setInfo(null); return; }
    let live = true;
    setInfo(undefined);
    fetchTokenInfo(chainKey, address).then((v) => { if (live) setInfo(v); });
    return () => { live = false; };
  }, [chainKey, address]);
  return info;
}
