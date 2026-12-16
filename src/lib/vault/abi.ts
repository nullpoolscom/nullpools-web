import { parseAbi } from 'viem';

export const vaultAbi = parseAbi([
  'struct Withdraw { bytes32 account; address token; uint256 amount; address to; uint256 relayerFee; address relayer; uint256 nonce; uint256 deadline; }',
  'struct Swap { bytes32 account; address tokenIn; address tokenOut; uint256 amountIn; uint256 minOut; bytes32 routeHash; uint256 relayerFee; address relayer; uint256 nonce; uint256 deadline; }',
  'function deposit(bytes32 account, address token, uint256 amount) payable',
  'function withdraw(Withdraw order, bytes keyBlob, bytes signature)',
  'function swap(Swap order, address target, bytes data, bytes keyBlob, bytes signature)',
  'function cancelNonce(bytes32 account, uint256 nonce, bytes keyBlob, bytes signature)',
  'function balanceOf(bytes32 account, address token) view returns (uint256)',
  'function keyOf(bytes32 account) view returns (address)',
  'function nonceUsed(bytes32 account, uint256 nonce) view returns (bool)',
  'function EXECUTOR() view returns (address)',
]);

export const erc20Abi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);

export const NATIVE_TOKEN = '0x0000000000000000000000000000000000000000' as const;
/** Sentinel aggregators use for the native coin. */
export const AGGREGATOR_NATIVE = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' as const;
