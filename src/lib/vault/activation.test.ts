import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CREATE2_PROXY, MCOPY_PROBE, parseActivation } from './activation';

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';
const C = '0x3333333333333333333333333333333333333333';
const good = () => ({
  version: 1, salt: `0x${'ab'.repeat(32)}`, proxy: CREATE2_PROXY, vault: C,
  steps: [{ name: 'keccakHelper', address: A, initCode: '0x600060006000' }, { name: 'verifier', address: B, initCode: '0x600160016001' }, { name: 'vault', address: C, initCode: '0x600260026002' }],
});

test('accepts a well-formed activation file', () => {
  const f = parseActivation(good());
  assert.equal(f.steps.length, 3);
  assert.equal(f.vault, C);
});

test('rejects a file with another proxy, wrong order, or a vault that is not the last step', () => {
  assert.throws(() => parseActivation({ ...good(), proxy: A }), /proxy/);
  const swapped = good(); [swapped.steps[0], swapped.steps[1]] = [swapped.steps[1]!, swapped.steps[0]!];
  assert.throws(() => parseActivation(swapped), /should be/);
  assert.throws(() => parseActivation({ ...good(), vault: A }), /not the vault/);
  assert.throws(() => parseActivation({ ...good(), version: 2 }), /version/);
  assert.throws(() => parseActivation(null), /version/);
});

test('the MCOPY probe really contains an MCOPY (0x5e) and ends in RETURN', () => {
  assert.match(MCOPY_PROBE, /5e/);
  assert.ok(MCOPY_PROBE.endsWith('f3'));
});
