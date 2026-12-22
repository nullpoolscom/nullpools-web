import assert from 'node:assert/strict';
import test from 'node:test';
import { ContractFunctionExecutionError, ContractFunctionRevertedError, toFunctionSelector } from 'viem';
import { vaultAbi } from './abi';
import { REVERT_TEXT, revertReason } from './feedRelay';

const revert = (name: string) => new ContractFunctionExecutionError(
  new ContractFunctionRevertedError({ abi: vaultAbi, data: toFunctionSelector(`${name}()`), functionName: 'swapPool' }),
  { abi: vaultAbi, args: [], contractAddress: '0xC33f5be802489609fFeeB08A7d983303e3700000', functionName: 'swapPool' },
);

test('a vault custom error is shown in words', () => {
  assert.equal(revertReason(revert('SlippageExceeded')), REVERT_TEXT.SlippageExceeded);
  assert.equal(revertReason(revert('NonceUsed')), REVERT_TEXT.NonceUsed);
});

test('an error without a vault reason falls back to the first line of the message', () => {
  assert.equal(revertReason(new Error('network down\nmore detail')), 'network down');
  assert.equal(revertReason(undefined), 'Could not check');
});
