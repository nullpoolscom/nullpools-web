import { createStore } from "@starknet-io/get-starknet-discovery";
import type { WalletWithStarknetFeatures } from "@starknet-io/get-starknet-wallet-standard/features";
import {
  WalletAccountV6,
  walletV6,
  type STRK20_ACTION,
} from "starknet";

export const STRK20_MAINNET_CHAIN_ID = "0x534e5f4d41494e";
export const STRK20_RECIPIENT_STORAGE_KEY = "nullpools.strk20Recipient";

const walletStore = createStore();
export type ConnectedStrk20Wallet = {
  wallet: WalletWithStarknetFeatures;
  account: WalletAccountV6;
};

let connectedWallet: ConnectedStrk20Wallet | null = null;
const connectedWalletListeners = new Set<(session: ConnectedStrk20Wallet | null) => void>();

export function getConnectedStrk20Wallet(): ConnectedStrk20Wallet | null {
  return connectedWallet;
}

export function subscribeToConnectedStrk20Wallet(
  listener: (session: ConnectedStrk20Wallet | null) => void,
): () => void {
  connectedWalletListeners.add(listener);
  return () => connectedWalletListeners.delete(listener);
}

function publishConnectedWallet(session: ConnectedStrk20Wallet | null): void {
  connectedWallet = session;
  for (const listener of connectedWalletListeners) listener(session);
}

export function getDiscoveredStarknetWallets(): WalletWithStarknetFeatures[] {
  return walletStore.getWallets();
}

export function subscribeToStarknetWallets(
  listener: (wallets: WalletWithStarknetFeatures[]) => void,
): () => void {
  return walletStore.subscribe((wallets) => listener([...wallets]));
}

export async function connectStrk20Wallet(
  wallet: WalletWithStarknetFeatures,
): Promise<WalletAccountV6> {
  const account = await WalletAccountV6.connect(
    { nodeUrl: "/api/starknet-rpc" },
    wallet,
  );
  const walletChainId = await walletV6.requestChainId(wallet);
  const readProviderChainId = await account.provider.getChainId();
  if (
    BigInt(walletChainId) !== BigInt(STRK20_MAINNET_CHAIN_ID)
    || BigInt(readProviderChainId) !== BigInt(STRK20_MAINNET_CHAIN_ID)
  ) {
    throw new Error("Switch the connected Starknet wallet to Starknet Mainnet (SN_MAIN).");
  }
  publishConnectedWallet({ wallet, account });
  return account;
}

export function getStrk20PrivateTokenBalance(
  entries: Array<{ token: string; balance: string }>,
  tokenAddress: string,
): bigint {
  const wanted = BigInt(normalizeStarknetAddress(tokenAddress));
  const matching = entries.find((entry) => BigInt(entry.token) === wanted);
  return BigInt(matching?.balance ?? "0x0");
}

export function hasSufficientStrk20PrivateBalance(
  available: bigint,
  required: bigint,
): boolean {
  return available >= required && required > 0n;
}

export function createStrk20DepositAction(
  tokenAddress: string,
  amount: string,
): STRK20_ACTION {
  const token = normalizeStarknetAddress(tokenAddress);
  const value = BigInt(amount);
  if (value <= 0n) throw new Error("The verified settlement amount must be greater than zero.");
  return {
    type: "deposit",
    token,
    amount: `0x${value.toString(16)}`,
  };
}

export type Strk20PrivateSwapActionInput = {
  inputTokenAddress: string;
  layerZeroFeeTokenAddress: string;
  amountIn: string;
  layerZeroNativeFee: string;
  nullpoolsOappAddress: string;
  privacyInvokeCalldata: string[];
};

export type Strk20PrivateInvokeCallDataInput = {
  operationId: string;
  inputAssetId: string;
  outputAssetId: string;
  amountIn: string;
  minAmountOut: string;
  poolId: string;
  routeId: string;
  deadline: string;
  recipient: string;
  optionsHex: string;
  nativeFee: string;
  lzTokenFee?: string;
  refundAddress: string;
};

/**
 * Serializes the compiled Cairo `privacy_invoke` ABI arguments. Bytes32 and
 * u256 values use Cairo's low/high u128 limb order; ByteArray uses Cairo's
 * full-word / pending-word representation.
 */
export function encodeNullpoolsPrivacyInvokeCalldata(
  input: Strk20PrivateInvokeCallDataInput,
): string[] {
  const recipient = normalizeStarknetAddress(input.recipient);
  const refundAddress = normalizeStarknetAddress(input.refundAddress);
  if (recipient !== refundAddress) {
    throw new Error("The LayerZero refund address must match the mapped STRK20 recipient.");
  }

  return [
    ...encodeU256(input.operationId, "The operation ID"),
    ...encodeU256(input.inputAssetId, "The input asset ID"),
    ...encodeU256(input.outputAssetId, "The output asset ID"),
    formatUint(input.amountIn, 128, "The private swap input"),
    formatUint(input.minAmountOut, 128, "The minimum output"),
    ...encodeU256(input.poolId, "The pool ID"),
    ...encodeU256(input.routeId, "The route ID"),
    formatUint(input.deadline, 64, "The operation deadline"),
    recipient,
    ...encodeCairoByteArray(input.optionsHex),
    ...encodeU256(input.nativeFee, "The LayerZero native fee"),
    ...encodeU256(input.lzTokenFee ?? "0", "The LayerZero token fee"),
    refundAddress,
  ];
}

/**
 * Builds the official STRK20 Wallet API action sequence:
 * withdraw the proven input and LZ fee to Nullpools, then invoke its callback
 * in the same STRK20 transaction. The privacy pool validates the note proof
 * and consumes its nullifier; the OApp separately checks the received token.
 */
export function createStrk20PrivateSwapActions(
  input: Strk20PrivateSwapActionInput,
): STRK20_ACTION[] {
  const inputToken = normalizeStarknetAddress(input.inputTokenAddress);
  const feeToken = normalizeStarknetAddress(input.layerZeroFeeTokenAddress);
  const recipient = normalizeStarknetAddress(input.nullpoolsOappAddress);
  const amountIn = parsePositiveFelt(input.amountIn, "The private swap input");
  const layerZeroNativeFee = parseNonNegativeFelt(
    input.layerZeroNativeFee,
    "The LayerZero fee",
  );
  if (input.privacyInvokeCalldata.length === 0) {
    throw new Error("The STRK20 callback calldata is missing.");
  }

  const calldata = input.privacyInvokeCalldata.map((value) =>
    normalizeFelt(value, "The STRK20 callback calldata"),
  );
  const actions: STRK20_ACTION[] = [
    {
      type: "withdraw",
      token: inputToken,
      amount: `0x${amountIn.toString(16)}`,
      recipient,
    },
  ];

  if (layerZeroNativeFee > 0n) {
    actions.push({
      type: "withdraw",
      token: feeToken,
      amount: `0x${layerZeroNativeFee.toString(16)}`,
      recipient,
    });
  }

  actions.push({
    type: "invoke",
    contract: recipient,
    calldata,
  });
  return actions;
}

export async function submitStrk20PrivateSwap(
  session: ConnectedStrk20Wallet,
  input: Strk20PrivateSwapActionInput,
): Promise<`0x${string}`> {
  const actions = createStrk20PrivateSwapActions(input);
  const result = await session.account.strk20InvokeTransaction(actions);
  if (!/^0x[0-9a-fA-F]+$/.test(result.transaction_hash)) {
    throw new Error("The STRK20 wallet did not return a valid Starknet transaction hash.");
  }
  return result.transaction_hash as `0x${string}`;
}

function parsePositiveFelt(value: string, label: string): bigint {
  const parsed = parseNonNegativeFelt(value, label);
  if (parsed === 0n) throw new Error(`${label} must be greater than zero.`);
  return parsed;
}

function parseNonNegativeFelt(value: string, label: string): bigint {
  let parsed: bigint;
  try {
    parsed = BigInt(value);
  } catch {
    throw new Error(`${label} is not a valid integer.`);
  }
  if (parsed < 0n || parsed >= (1n << 251n)) {
    throw new Error(`${label} is outside the valid felt range.`);
  }
  return parsed;
}

function normalizeFelt(value: string, label: string): string {
  const parsed = parseNonNegativeFelt(value, label);
  return `0x${parsed.toString(16)}`;
}

function encodeU256(value: string, label: string): string[] {
  const parsed = parseUnsignedInteger(value, 256, label);
  const mask = (1n << 128n) - 1n;
  return [
    `0x${(parsed & mask).toString(16)}`,
    `0x${(parsed >> 128n).toString(16)}`,
  ];
}

function formatUint(value: string, bits: number, label: string): string {
  const parsed = parseUnsignedInteger(value, bits, label);
  return `0x${parsed.toString(16)}`;
}

function parseUnsignedInteger(value: string, bits: number, label: string): bigint {
  let parsed: bigint;
  try {
    parsed = BigInt(value);
  } catch {
    throw new Error(`${label} is not a valid integer.`);
  }
  if (parsed < 0n || parsed >= (1n << BigInt(bits))) {
    throw new Error(`${label} is outside the valid u${bits} range.`);
  }
  return parsed;
}

function encodeCairoByteArray(hex: string): string[] {
  if (!/^0x(?:[0-9a-fA-F]{2})*$/.test(hex)) {
    throw new Error("LayerZero options must be an even-length 0x-prefixed byte string.");
  }
  const bytes = hex.slice(2).match(/.{2}/g) ?? [];
  const fullWordCount = Math.floor(bytes.length / 31);
  const result = [`0x${fullWordCount.toString(16)}`];
  for (let index = 0; index < fullWordCount; index += 1) {
    const word = bytes.slice(index * 31, (index + 1) * 31).join("");
    result.push(`0x${BigInt(`0x${word}`).toString(16)}`);
  }
  const pendingBytes = bytes.slice(fullWordCount * 31);
  const pendingWord = pendingBytes.length === 0
    ? 0n
    : BigInt(`0x${pendingBytes.join("")}`);
  result.push(`0x${pendingWord.toString(16)}`, `0x${pendingBytes.length.toString(16)}`);
  return result;
}

export function normalizeStarknetAddress(value: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(value)) {
    throw new Error("The Starknet address is invalid.");
  }
  const parsed = BigInt(value);
  if (parsed <= 0n || parsed >= (1n << 251n)) {
    throw new Error("The Starknet address is outside the valid address range.");
  }
  return `0x${parsed.toString(16)}`;
}

export function saveStrk20Recipient(address: string): void {
  const normalized = normalizeStarknetAddress(address);
  localStorage.setItem(STRK20_RECIPIENT_STORAGE_KEY, normalized);
  window.dispatchEvent(new CustomEvent("nullpools:strk20-recipient-change"));
}

export function loadStrk20Recipient(): string | null {
  const stored = localStorage.getItem(STRK20_RECIPIENT_STORAGE_KEY);
  if (!stored) return null;
  try {
    return normalizeStarknetAddress(stored);
  } catch {
    localStorage.removeItem(STRK20_RECIPIENT_STORAGE_KEY);
    return null;
  }
}
