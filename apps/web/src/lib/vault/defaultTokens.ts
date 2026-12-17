import type { Address } from 'viem';

/**
 * The token each chain starts with next to its native coin, a stablecoin wherever one is documented, so Swap and Create market open on a useful pair.
 * Only addresses taken from the issuer's or the chain's own documentation are listed: Circle's USDC table, Robinhood
 * Chain's contract page (USDG), and the explorer or custody docs noted per line. A chain without a line has no source
 * we could check yet and starts with the native coin alone. An address that is not an ERC-20 on its chain is simply skipped.
 */
export interface DefaultStable { symbol: string; address: Address }

export const DEFAULT_STABLE: Record<number, DefaultStable> = {
  33139: { symbol: 'USDC.e', address: '0xF1815bd50389c46847f0Bda824eC8da914045D14' }, // Stargate bridged USDC; symbol and 6 decimals read on-chain
  80094: { symbol: 'USDC.e', address: '0x549943e04f40284185054145c6E4e9568C1D3241' }, // Berachain, Stargate bridged USDC; about $1, $112k liquidity on DexScreener
  169: { symbol: 'USDC', address: '0xb73603C5d87fA094B7314C74ACE2e64D165016fb' }, // Manta Pacific; about $1, $1.5M liquidity on DexScreener
  747474: { symbol: 'vbUSDC', address: '0x203A662b0BD271A6ed5a60EdFbd04bFce608FD36' }, // Katana, Vault Bridge USDC; about $1, $1.9M liquidity on DexScreener
  1868: { symbol: 'USDC.e', address: '0xbA9986D2381edf1DA03B0B9c1f8b00dc4AacC369' }, // Soneium, bridged USDC; about $1, $190k liquidity on DexScreener
  99901: { symbol: 'KNTQ', address: '0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0' }, // Elysium has no stablecoin we could confirm; KNTQ trades against WHYPE there
  4663: { symbol: 'USDG', address: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' }, // Robinhood Chain docs
  1: { symbol: 'USDC', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' }, // Circle USDC table
  42161: { symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' }, // Circle USDC table
  43114: { symbol: 'USDC', address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E' }, // Circle USDC table
  8453: { symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' }, // Circle USDC table
  42220: { symbol: 'USDC', address: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C' }, // Circle USDC table
  25: { symbol: 'USDC', address: '0x3D7F2C478aAfdB65542BCB44bCeeC05849999d2D' }, // Circle USDC table
  999: { symbol: 'USDC', address: '0xb88339CB7199b77E23DB6E890353E22632Ba630f' }, // Circle USDC table
  57073: { symbol: 'USDC', address: '0x2D270e6886d130D724215A266106e6832161EAEd' }, // Circle USDC table
  59144: { symbol: 'USDC', address: '0x176211869cA2b568f2A7D4EE941E073a821EE1ff' }, // Circle USDC table
  143: { symbol: 'USDC', address: '0x754704Bc059F8C67012fEd69BC8A327a5aafb603' }, // Circle USDC table
  10: { symbol: 'USDC', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85' }, // Circle USDC table
  9745: { symbol: 'USDC', address: '0x2d661C89D812261039AF9764eceaAee884f5F67F' }, // Circle USDC table
  137: { symbol: 'USDC', address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359' }, // Circle USDC table
  1329: { symbol: 'USDC', address: '0xe15fC38F6D8c56aF07bbCBe3BAf5708A2Bf42392' }, // Circle USDC table
  146: { symbol: 'USDC', address: '0x29219dd400f2Bf60E5a23d13Be72B486D4038894' }, // Circle USDC table
  130: { symbol: 'USDC', address: '0x078D782b760474a361dDA0AF3839290b0EF57AD6' }, // Circle USDC table
  480: { symbol: 'USDC', address: '0x79A02482A880bCE3F13e09Da970dC34db4CD24d1' }, // Circle USDC table
  56: { symbol: 'USDT', address: '0x55d398326f99059fF775485246999027B3197955' }, // BscScan token page
  534352: { symbol: 'USDC', address: '0x06eFdBFf2a14a7c8E15944D1F4A48F9F95F663A4' }, // Scroll bridged USDC
  5000: { symbol: 'USDC', address: '0x09Bc4E0D864854c6aFB6eB9A9cdF58aC190D0dF9' }, // Mantle, listed by BitGo
  100: { symbol: 'USDC.e', address: '0x2a22f9c3b484c3629090FeED35F17Ff8F88f76F0' }, // Gnosis bridged USDC
};

export const defaultStableFor = (chainId: number): DefaultStable | undefined => DEFAULT_STABLE[chainId];
