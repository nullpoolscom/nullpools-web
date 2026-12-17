import { DEFAULT_STABLE } from './defaultTokens';

/** Tether's own USDT contract per chain (the issuer's or the chain's documented address). Matched by address, never by symbol. */
const USDT: Record<number, string> = {
  1: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  56: '0x55d398326f99059fF775485246999027B3197955',
  137: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  42161: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
  10: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
  43114: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
};

/**
 * The bundled-logo key (USDT, USDC, USDG) for a token whose exact contract we know on that chain, else undefined.
 * Only an address match counts, so a token that merely shares a symbol never borrows a logo.
 */
export function knownTokenLogoKey(chainId: number | undefined, address: string | null | undefined): string | undefined {
  if (chainId === undefined || !address) return undefined;
  const a = address.toLowerCase();
  if (USDT[chainId]?.toLowerCase() === a) return 'USDT';
  const d = DEFAULT_STABLE[chainId];
  if (d && d.address.toLowerCase() === a) return d.symbol.toUpperCase().replace(/^VB/, '').replace(/\.E$/, '');
  return undefined;
}
