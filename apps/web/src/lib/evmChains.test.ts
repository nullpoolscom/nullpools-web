import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeEvmChains, connectStartChain } from './evmChains.ts';

test('a wallet connection starts on Ethereum, not on a chain wallets do not know', () => {
  assert.equal(connectStartChain(activeEvmChains).chainId, 1);
  assert.notEqual(activeEvmChains[0]?.chainId, 1, 'the list itself still leads with Robinhood Chain');
});

test('falls back to the first chain when Ethereum is not listed', () => {
  const list = [{ chainId: 4663 }, { chainId: 56 }];
  assert.equal(connectStartChain(list).chainId, 4663);
});
