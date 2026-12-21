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
 * Uniswap's own UNI token per chain, from the Uniswap documentation (developers.uniswap.org, "UNI Token", Ethereum plus
 * "Other networks"). Matched by address, never by symbol, so a look-alike "UNI" never gets the logo.
 */
const UNI: Record<number, string> = {
  1: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
  42161: '0xFa7F8980b0f1E64A2062791cc3b0871572f1F7f0',
  10: '0x6fd9d7AD17242c41f7131d257212c54A0e816691',
  137: '0x06e8bdE95BE4ce5cB1134BD47aD18a79fFB35822',
  8453: '0xc3De830EA07524a0761646a6a4e4be0e114a3C83',
  56: '0x06e8bdE95BE4ce5cB1134BD47aD18a79fFB35822',
  42220: '0xd7493e84a060292CDca6B67619402F7702336bF4',
  130: '0x8f187aA05619a017077f5308904739877ce9eA21',
  480: '0x6fD31f56eb971113bEA12C5883deC68337b3B7b5',
  1868: '0x8f187aA05619a017077f5308904739877ce9eA21',
  7777777: '0xE7798f023fC62146e8Aa1b36Da45fb70855a77Ea',
};

/** Kraken's wrapped bitcoin on Ink, from Kraken's kBTC support page (contract list). DexScreener has no image for it. */
const KBTC: Record<number, string> = { 57073: '0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98' };

/** KNTQ on Elysium. It has no logo of its own on DexScreener, so it shows the Elysium mark. */
const KNTQ: Record<number, string> = { 99901: '0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0' };

/**
 * The bundled-logo key (USDT, USDC, USDG, UNI, KBTC, KNTQ) for a token whose exact contract we know on that chain, else undefined.
 * Only an address match counts, so a token that merely shares a symbol never borrows a logo.
 */
export function knownTokenLogoKey(chainId: number | undefined, address: string | null | undefined): string | undefined {
  if (chainId === undefined || !address) return undefined;
  const a = address.toLowerCase();
  if (USDT[chainId]?.toLowerCase() === a) return 'USDT';
  if (UNI[chainId]?.toLowerCase() === a) return 'UNI';
  if (KBTC[chainId]?.toLowerCase() === a) return 'KBTC';
  if (KNTQ[chainId]?.toLowerCase() === a) return 'KNTQ';
  const d = DEFAULT_STABLE[chainId];
  if (d && d.address.toLowerCase() === a) return d.symbol.toUpperCase().replace(/^VB/, '').replace(/\.E$/, '');
  return undefined;
}
