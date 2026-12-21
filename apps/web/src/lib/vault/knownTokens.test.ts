import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knownTokenLogoKey } from './knownTokens';

test('USDT on BNB Chain and Ethereum is recognised by its contract address', () => {
  assert.equal(knownTokenLogoKey(56, '0x55d398326f99059fF775485246999027B3197955'), 'USDT');
  assert.equal(knownTokenLogoKey(56, '0x55D398326F99059FF775485246999027B3197955'.toLowerCase()), 'USDT');
  assert.equal(knownTokenLogoKey(1, '0xdAC17F958D2ee523a2206206994597C13D831ec7'), 'USDT');
});

test('each chain default stablecoin maps to its bundled logo', () => {
  assert.equal(knownTokenLogoKey(1, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'), 'USDC');
  assert.equal(knownTokenLogoKey(100, '0x2a22f9c3b484c3629090FeED35F17Ff8F88f76F0'), 'USDC');
  assert.equal(knownTokenLogoKey(747474, '0x203A662b0BD271A6ed5a60EdFbd04bFce608FD36'), 'USDC');
  assert.equal(knownTokenLogoKey(4663, '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168'), 'USDG');
});

test('a token that only shares the symbol, or the same address on another chain, gets nothing', () => {
  assert.equal(knownTokenLogoKey(56, '0x0000000000000000000000000000000000000001'), undefined);
  assert.equal(knownTokenLogoKey(8453, '0x55d398326f99059fF775485246999027B3197955'), undefined);
  assert.equal(knownTokenLogoKey(undefined, '0x55d398326f99059fF775485246999027B3197955'), undefined);
});

test('UNI is recognised by its contract on each chain Uniswap documents, and only there', () => {
  assert.equal(knownTokenLogoKey(1, '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984'), 'UNI');
  assert.equal(knownTokenLogoKey(1, '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984'), 'UNI');
  assert.equal(knownTokenLogoKey(8453, '0xc3De830EA07524a0761646a6a4e4be0e114a3C83'), 'UNI');
  assert.equal(knownTokenLogoKey(56, '0x06e8bdE95BE4ce5cB1134BD47aD18a79fFB35822'), 'UNI');
  assert.equal(knownTokenLogoKey(137, '0x06e8bdE95BE4ce5cB1134BD47aD18a79fFB35822'), 'UNI');
  // the same address on a chain where it is not UNI, and a token that only shares the symbol, get nothing
  assert.equal(knownTokenLogoKey(8453, '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984'), undefined);
  assert.equal(knownTokenLogoKey(1, '0x0000000000000000000000000000000000000002'), undefined);
});

test('kBTC on Ink and KNTQ on Elysium are recognised by contract, and only on their own chain', () => {
  assert.equal(knownTokenLogoKey(57073, '0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98'), 'KBTC');
  assert.equal(knownTokenLogoKey(1, '0x73E0C0d45E048D25Fc26Fa3159b0aA04BfA4Db98'), undefined);
  assert.equal(knownTokenLogoKey(99901, '0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0'), 'KNTQ');
  assert.equal(knownTokenLogoKey(57073, '0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0'), undefined);
});
