import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeEvmChains } from './evmChains';
import { buildRelayerEnv } from './relayerConfig';

test('env lists the selected chains and never contains a key value', () => {
  const env = buildRelayerEnv(activeEvmChains.filter((c) => c.id === 'base' || c.id === 'ethereum'));
  assert.match(env, /^CHAINS=ethereum,base$/m);
  assert.match(env, /^RELAYER_PRIVATE_KEY=<[^>]+>$/m);
  assert.doesNotMatch(env, /0x[0-9a-fA-F]{64}/);
});

test('the relayer reads the same chain list as the web app', async (t) => {
  const { readFileSync, existsSync } = await import('node:fs');
  const file = new URL('../../../../../relayer/src/chains.json', import.meta.url);
  if (!existsSync(file)) return t.skip('relayer package not present (split repo)');
  const web = readFileSync(new URL('./chains.json', import.meta.url), 'utf8');
  assert.equal(readFileSync(file, 'utf8'), web);
});

test('chain list: unique ids, public https RPCs, known compat values', () => {
  assert.ok(activeEvmChains.length >= 40);
  assert.equal(new Set(activeEvmChains.map((c) => c.id)).size, activeEvmChains.length);
  assert.equal(new Set(activeEvmChains.map((c) => c.chainId)).size, activeEvmChains.length);
  for (const c of activeEvmChains) {
    assert.ok(c.rpcUrl && (c.rpcUrl.startsWith('https://') || c.rpcUrl.startsWith('/api/')), c.id);
    assert.ok(!c.rpcUrl.includes('?') && !/[0-9a-f]{32}/.test(c.rpcUrl), `${c.id} RPC must not carry a key`);
    assert.ok(['confirmed', 'expected', 'check'].includes(c.compat), c.id);
    assert.ok(c.logo.startsWith('/chains/'), c.id);
  }
  for (const gone of [1088, 2222, 1101, 324, 2741]) assert.ok(!activeEvmChains.some((c) => c.chainId === gone), `chain ${gone} is not supported`);
});

test('every chain has a logo file', async () => {
  const { existsSync } = await import('node:fs');
  for (const c of activeEvmChains) assert.ok(existsSync(new URL(`../../public${c.logo}`, import.meta.url)), c.logo);
});
