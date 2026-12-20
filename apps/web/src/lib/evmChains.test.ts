import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeEvmChains, connectStartChain, walletAddChainParams } from './evmChains.ts';

test('a wallet connection starts on Ethereum, not on a chain wallets do not know', () => {
  assert.equal(connectStartChain(activeEvmChains).chainId, 1);
  assert.notEqual(activeEvmChains[0]?.chainId, 1, 'the list itself still leads with Robinhood Chain');
});

test('falls back to the first chain when Ethereum is not listed', () => {
  const list = [{ chainId: 4663 }, { chainId: 56 }];
  assert.equal(connectStartChain(list).chainId, 4663);
});

test('the add-chain request for Robinhood Chain uses its own public RPC', () => {
  const params = walletAddChainParams(4663);
  assert.ok(params);
  assert.equal(params.chainId, '0x1237');
  assert.equal(params.chainName, 'Robinhood Chain');
  assert.equal(params.nativeCurrency.symbol, 'ETH');
  assert.deepEqual(params.rpcUrls, ['https://rpc.mainnet.chain.robinhood.com']);
  assert.ok(params.rpcUrls.every((u) => u.startsWith('https://') && !u.includes('nullpools')));
});

test('there is no add-chain request for a chain that is not listed', () => {
  assert.equal(walletAddChainParams(999999), null);
});

test('Kaia is listed with its official public RPC', () => {
  const kaia = activeEvmChains.find((c) => c.chainId === 8217);
  assert.ok(kaia);
  assert.equal(kaia.nativeSymbol, 'KAIA');
  assert.equal(kaia.rpcUrl, 'https://public-en.node.kaia.io');
});
