import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keccak256, encodeAbiParameters, parseAbiParameters, type Hex } from 'viem';
import { CREATE2_PROXY } from './activation';
import { forwarderAddress, forwarderInitCode, forwarderSalt } from './forwarder';
import { FORWARDER_CREATION_CODE } from './forwarderCode';

const vault = '0x5Bb8dfbcEb4e883B9E9C11b515A10fFe122264c9';
const account = `0x${'ab'.repeat(32)}` as Hex;
const ZERO = '0x0000000000000000000000000000000000000000';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

test('salt matches the contract-side tests: keccak(abi.encode(account, token))', () => {
  assert.equal(forwarderSalt(account, ZERO), keccak256(encodeAbiParameters(parseAbiParameters('bytes32, address'), [account, ZERO])));
});

test('init code is the generated creation code plus the three constructor arguments', () => {
  const code = forwarderInitCode(vault, account, USDC);
  assert.ok(code.startsWith(FORWARDER_CREATION_CODE));
  assert.equal(code.length, FORWARDER_CREATION_CODE.length + 3 * 64);
});

test('addresses are stable and differ per account, token and vault', () => {
  const a = forwarderAddress(vault, account, ZERO);
  assert.equal(a, forwarderAddress(vault, account, ZERO));
  assert.notEqual(a, forwarderAddress(vault, account, USDC));
  assert.notEqual(a, forwarderAddress(vault, `0x${'cd'.repeat(32)}` as Hex, ZERO));
  assert.notEqual(a, forwarderAddress('0x1111111111111111111111111111111111111111', account, ZERO));
  assert.match(a, /^0x[0-9a-fA-F]{40}$/);
  assert.ok(CREATE2_PROXY);
});
