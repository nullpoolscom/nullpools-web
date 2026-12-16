import { createWalletClient, getAddress, http, type Address, type Hex, type PublicClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { EvmChainInfo } from '../evmChains';
import { viemChainFor } from '../evmChains';
import { NATIVE_TOKEN, vaultAbi } from '../vault/abi';

export interface OneTimeWallet { index: number; address: Address }

/** The one-time wallet for this account and index. Same account and index always give the same address. */
export function oneTimeWallet(derive: (label: string) => Hex, index: number): OneTimeWallet {
  return { index, address: privateKeyToAccount(derive(`deposit/${index}`)).address };
}

const RETRY = /insufficient funds|exceeds the balance|gas required exceeds/i;

/**
 * Moves everything in a one-time wallet into the vault, credited to the account. The gas comes out of
 * the wallet's own balance, so the vault gets what is left. Layer-2 data fees are not in the gas
 * estimate, so the reserve starts generous and grows if the chain still says the balance is short.
 */
export async function sweepIntoVault(
  pub: PublicClient,
  chain: EvmChainInfo,
  derive: (label: string) => Hex,
  index: number,
  accountId: Hex,
): Promise<{ hash: Hex; value: bigint }> {
  if (!chain.vault) throw new Error('The vault is not deployed on this chain yet.');
  const signer = privateKeyToAccount(derive(`deposit/${index}`));
  const viemChain = viemChainFor(chain);
  const wallet = createWalletClient({ account: signer, chain: viemChain, transport: http(viemChain.rpcUrls.default.http[0]) });
  const balance = await pub.getBalance({ address: signer.address });
  if (balance === 0n) throw new Error('The one-time wallet has no funds yet.');
  const fees = await pub.estimateFeesPerGas();
  const maxFee = fees.maxFeePerGas ?? fees.gasPrice ?? (await pub.getGasPrice());
  const probe = balance / 2n;
  const gas = await pub.estimateContractGas({ address: chain.vault, abi: vaultAbi, functionName: 'deposit', args: [accountId, NATIVE_TOKEN, probe], value: probe, account: signer.address });
  const limit = (gas * 13n) / 10n;
  let lastError: unknown = null;
  for (const factor of [3n, 6n, 12n]) {
    const reserve = limit * maxFee * factor;
    const value = balance - reserve;
    if (value <= 0n) throw new Error('The exchange payout is too small to cover the network fee. The funds stay in the one-time wallet and can be recovered later.');
    try {
      const hash = await wallet.writeContract({
        address: chain.vault, abi: vaultAbi, functionName: 'deposit', args: [accountId, NATIVE_TOKEN, value], value,
        gas: limit, maxFeePerGas: maxFee, maxPriorityFeePerGas: fees.maxPriorityFeePerGas ?? undefined,
      });
      return { hash, value };
    } catch (e) {
      lastError = e;
      if (!RETRY.test(e instanceof Error ? e.message : String(e))) throw e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The deposit could not be sent.');
}

/** Looks through the first `count` one-time wallets for leftover funds, for recovery after an interrupted route. */
export async function scanWallets(pub: PublicClient, derive: (label: string) => Hex, count = 25): Promise<{ index: number; address: Address; balance: bigint }[]> {
  const found: { index: number; address: Address; balance: bigint }[] = [];
  for (let i = 0; i < count; i++) {
    const address = getAddress(privateKeyToAccount(derive(`deposit/${i}`)).address);
    const balance = await pub.getBalance({ address });
    if (balance > 0n) found.push({ index: i, address, balance });
  }
  return found;
}
