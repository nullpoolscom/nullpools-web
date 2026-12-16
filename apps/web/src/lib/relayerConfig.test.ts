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

test('every web chain id exists in the relayer chain list', async (t) => {
  const { readFileSync, existsSync } = await import('node:fs');
  const file = new URL('../../../../../relayer/src/chains.ts', import.meta.url);
  if (!existsSync(file)) return t.skip('relayer package not present (split repo)');
  const src = readFileSync(file, 'utf8');
  for (const c of activeEvmChains) assert.ok(src.includes(`id: "${c.id}"`) && src.includes(`chainId: ${c.chainId}`), c.id);
});
