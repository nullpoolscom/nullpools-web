import { getAddress, type Address, type Hex, type PublicClient, type WalletClient } from 'viem';
import { erc20Abi, NATIVE_TOKEN, vaultAbi } from './abi';
import type { SignedSwap, SignedWithdraw } from './trade';

export interface VaultState {
  balances: Record<string, bigint>;
  keyRegistered: boolean;
}

export async function readVaultState(pub: PublicClient, vault: Address, account: Hex, tokens: readonly Address[]): Promise<VaultState> {
  const [keyOf, ...balances] = await Promise.all([
    pub.readContract({ address: vault, abi: vaultAbi, functionName: 'keyOf', args: [account] }),
    ...tokens.map((token) => pub.readContract({ address: vault, abi: vaultAbi, functionName: 'balanceOf', args: [account, token] })),
  ]);
  return {
    keyRegistered: keyOf !== NATIVE_TOKEN,
    balances: Object.fromEntries(tokens.map((t, i) => [t.toLowerCase(), balances[i] as bigint])),
  };
}

export interface TokenMeta {
  address: Address;
  symbol: string;
  decimals: number;
}

export async function readTokenMeta(pub: PublicClient, token: Address, nativeSymbol: string): Promise<TokenMeta> {
  if (token.toLowerCase() === NATIVE_TOKEN) return { address: NATIVE_TOKEN, symbol: nativeSymbol, decimals: 18 };
  const address = getAddress(token);
  const [symbol, decimals] = await Promise.all([
    pub.readContract({ address, abi: erc20Abi, functionName: 'symbol' }),
    pub.readContract({ address, abi: erc20Abi, functionName: 'decimals' }),
  ]);
  return { address, symbol, decimals };
}

export async function readWalletBalance(pub: PublicClient, owner: Address, token: Address): Promise<bigint> {
  if (token.toLowerCase() === NATIVE_TOKEN) return pub.getBalance({ address: owner });
  return pub.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [owner] });
}

type Step = (message: string) => void;

/** Deposits into the vault credited to the shadow account. ERC-20s are approved first, for the exact amount. */
export async function depositToVault(
  pub: PublicClient,
  wallet: WalletClient,
  p: { vault: Address; account: Hex; token: Address; amount: bigint; owner: Address },
  step: Step = () => {},
): Promise<Hex> {
  const native = p.token.toLowerCase() === NATIVE_TOKEN;
  if (!native) {
    const allowance = await pub.readContract({ address: p.token, abi: erc20Abi, functionName: 'allowance', args: [p.owner, p.vault] });
    if (allowance < p.amount) {
      step('Approve the token in your wallet');
      // Some tokens (USDT) refuse to change a non-zero allowance, so clear it first.
      if (allowance > 0n) {
        const reset = await wallet.writeContract({ address: p.token, abi: erc20Abi, functionName: 'approve', args: [p.vault, 0n], account: p.owner, chain: wallet.chain ?? null });
        await pub.waitForTransactionReceipt({ hash: reset });
      }
      const approval = await wallet.writeContract({ address: p.token, abi: erc20Abi, functionName: 'approve', args: [p.vault, p.amount], account: p.owner, chain: wallet.chain ?? null });
      await pub.waitForTransactionReceipt({ hash: approval });
    }
  }
  step('Confirm the deposit in your wallet');
  const hash = await wallet.writeContract({
    address: p.vault, abi: vaultAbi, functionName: 'deposit', args: [p.account, p.token, p.amount],
    value: native ? p.amount : 0n, account: p.owner, chain: wallet.chain ?? null,
  });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The deposit transaction reverted.');
  return hash;
}

/** Sends a signed order from the user's own wallet instead of waiting for a relayer. The fee then comes back to that wallet. */
export async function selfRelay(
  pub: PublicClient,
  wallet: WalletClient,
  p: { vault: Address; owner: Address; keyBlob: Hex; keyRegistered: boolean; signed: SignedWithdraw | SignedSwap },
): Promise<Hex> {
  const blob = p.keyRegistered ? ('0x' as Hex) : p.keyBlob;
  const base = { address: p.vault, abi: vaultAbi, account: p.owner, chain: wallet.chain ?? null } as const;
  const request =
    p.signed.kind === 'withdraw'
      ? ({ ...base, functionName: 'withdraw', args: [p.signed.order, blob, p.signed.signature] } as const)
      : ({ ...base, functionName: 'swap', args: [p.signed.order, p.signed.route.target, p.signed.route.data, blob, p.signed.signature] } as const);
  // Simulate first so a doomed transaction never reaches the wallet.
  const gas = await pub.estimateContractGas(request as never);
  const hash = await wallet.writeContract({ ...request, gas: (gas * 12n) / 10n } as never);
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction reverted.');
  return hash;
}

export async function cancelOnChain(
  pub: PublicClient,
  wallet: WalletClient,
  p: { vault: Address; owner: Address; account: Hex; nonce: bigint; signature: Hex; keyBlob: Hex; keyRegistered: boolean },
): Promise<Hex> {
  const hash = await wallet.writeContract({
    address: p.vault, abi: vaultAbi, functionName: 'cancelNonce',
    args: [p.account, p.nonce, p.keyRegistered ? '0x' : p.keyBlob, p.signature], account: p.owner, chain: wallet.chain ?? null,
  });
  await pub.waitForTransactionReceipt({ hash });
  return hash;
}

export async function isNonceUsed(pub: PublicClient, vault: Address, account: Hex, nonce: bigint): Promise<boolean> {
  return pub.readContract({ address: vault, abi: vaultAbi, functionName: 'nonceUsed', args: [account, nonce] });
}

export async function readExecutor(pub: PublicClient, vault: Address): Promise<Address> {
  return pub.readContract({ address: vault, abi: vaultAbi, functionName: 'EXECUTOR' });
}
