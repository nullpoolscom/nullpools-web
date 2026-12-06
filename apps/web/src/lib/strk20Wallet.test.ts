import assert from "node:assert/strict";
import test from "node:test";
import {
  createStrk20PrivateSwapActions,
  encodeNullpoolsPrivacyInvokeCalldata,
  getStrk20PrivateTokenBalance,
  hasSufficientStrk20PrivateBalance,
  submitStrk20PrivateSwap,
} from "./strk20Wallet";

test("matches a STRK20 balance by Starknet token address", () => {
  const balance = getStrk20PrivateTokenBalance(
    [
      { token: "0x11", balance: "0x2a" },
      { token: "0x22", balance: "0x64" },
    ],
    "0x00022",
  );

  assert.equal(balance, 100n);
});

test("returns zero when the connected private wallet has no entry for the token", () => {
  assert.equal(
    getStrk20PrivateTokenBalance([{ token: "0x11", balance: "0x2a" }], "0x22"),
    0n,
  );
});

test("requires a positive amount and enough private balance", () => {
  assert.equal(hasSufficientStrk20PrivateBalance(100n, 100n), true);
  assert.equal(hasSufficientStrk20PrivateBalance(99n, 100n), false);
  assert.equal(hasSufficientStrk20PrivateBalance(100n, 0n), false);
});

test("builds a proof-backed withdrawal, fee withdrawal, and callback action in order", () => {
  assert.deepEqual(
    createStrk20PrivateSwapActions({
      inputTokenAddress: "0x11",
      layerZeroFeeTokenAddress: "0x22",
      amountIn: "0x64",
      layerZeroNativeFee: "0xa",
      nullpoolsOappAddress: "0x33",
      privacyInvokeCalldata: ["0x44", "0x55"],
    }),
    [
      { type: "withdraw", token: "0x11", amount: "0x64", recipient: "0x33" },
      { type: "withdraw", token: "0x22", amount: "0xa", recipient: "0x33" },
      { type: "invoke", contract: "0x33", calldata: ["0x44", "0x55"] },
    ],
  );
});

test("omits a zero-fee withdrawal but keeps the invoke callback", () => {
  const actions = createStrk20PrivateSwapActions({
    inputTokenAddress: "0x11",
    layerZeroFeeTokenAddress: "0x22",
    amountIn: "0x64",
    layerZeroNativeFee: "0",
    nullpoolsOappAddress: "0x33",
    privacyInvokeCalldata: ["0x44"],
  });

  assert.equal(actions.length, 2);
  assert.equal(actions[0]?.type, "withdraw");
  assert.equal(actions[1]?.type, "invoke");
});

test("rejects a zero private input and malformed callback calldata", () => {
  const base = {
    inputTokenAddress: "0x11",
    layerZeroFeeTokenAddress: "0x22",
    amountIn: "0x64",
    layerZeroNativeFee: "0xa",
    nullpoolsOappAddress: "0x33",
    privacyInvokeCalldata: ["0x44"],
  };

  assert.throws(
    () => createStrk20PrivateSwapActions({ ...base, amountIn: "0x0" }),
    /must be greater than zero/,
  );
  assert.throws(
    () => createStrk20PrivateSwapActions({ ...base, privacyInvokeCalldata: ["not-a-felt"] }),
    /valid integer/,
  );
});

test("serializes callback Bytes32, fee, and ByteArray values using Cairo ABI limb order", () => {
  const calldata = encodeNullpoolsPrivacyInvokeCalldata({
    operationId: "0x100000000000000000000000000000002",
    inputAssetId: "0x3",
    outputAssetId: "0x4",
    amountIn: "5",
    minAmountOut: "6",
    poolId: "0x7",
    routeId: "0x8",
    deadline: "9",
    recipient: "0xa",
    optionsHex: "0x010203",
    nativeFee: "0xb",
    lzTokenFee: "0",
    refundAddress: "0xa",
  });

  assert.deepEqual(calldata.slice(0, 6), [
    "0x2",
    "0x1",
    "0x3",
    "0x0",
    "0x4",
    "0x0",
  ]);
  assert.deepEqual(calldata.slice(14, 19), [
    "0x0",
    "0x10203",
    "0x3",
    "0xb",
    "0x0",
  ]);
  assert.equal(calldata.at(-1), "0xa");
});

test("rejects invalid Cairo callback widths and a mismatched refund address", () => {
  const base = {
    operationId: "0x1",
    inputAssetId: "0x2",
    outputAssetId: "0x3",
    amountIn: "5",
    minAmountOut: "6",
    poolId: "0x7",
    routeId: "0x8",
    deadline: "9",
    recipient: "0xa",
    optionsHex: "0x",
    nativeFee: "0xb",
    refundAddress: "0xa",
  };

  assert.throws(
    () => encodeNullpoolsPrivacyInvokeCalldata({ ...base, amountIn: (1n << 128n).toString() }),
    /u128 range/,
  );
  assert.throws(
    () => encodeNullpoolsPrivacyInvokeCalldata({ ...base, refundAddress: "0xc" }),
    /must match/,
  );
});

test("submits the composed actions through the connected STRK20 wallet approval API", async () => {
  let receivedActions: unknown;
  const session = {
    account: {
      strk20InvokeTransaction: async (actions: unknown) => {
        receivedActions = actions;
        return { transaction_hash: "0xabc123" };
      },
    },
  } as never;
  const hash = await submitStrk20PrivateSwap(session, {
    inputTokenAddress: "0x11",
    layerZeroFeeTokenAddress: "0x22",
    amountIn: "0x64",
    layerZeroNativeFee: "0xa",
    nullpoolsOappAddress: "0x33",
    privacyInvokeCalldata: ["0x44"],
  });

  assert.equal(hash, "0xabc123");
  assert.equal(Array.isArray(receivedActions), true);
  assert.equal((receivedActions as unknown[]).length, 3);
});
