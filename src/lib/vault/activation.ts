import { concatHex, getAddress, isAddress, isHex, type Address, type Hex, type PublicClient, type WalletClient } from 'viem';

/**
 * Activating a chain = deploying the three contracts of the shared pool (keccak helper, ML-DSA verifier,
 * vault) through the standard CREATE2 proxy. The init codes are fixed, so the vault address is the same on
 * every chain and nobody can swap in a different contract: the app only trusts code at that exact address.
 * The person who activates a chain pays the gas once. They get no special rights afterwards.
 */

/** Arachnid's deterministic deployment proxy, present on most EVM chains at this address. */
export const CREATE2_PROXY: Address = '0x4e59b44847b379578588920cA78FbF26c0B4956C';

/**
 * Init code that runs one MCOPY (a Cancun opcode the ML-DSA verifier needs) and returns 1 byte.
 * Sent as an eth_call "deployment", it returns 0x01 on a chain that supports MCOPY and fails on one that does not.
 */
export const MCOPY_PROBE: Hex = '0x60016000536001600060205e60016020f3';

export interface ActivationStep { name: 'keccakHelper' | 'verifier' | 'vault'; address: Address; initCode: Hex }
export interface ActivationFile { version: 1; salt: Hex; proxy: Address; vault: Address; steps: ActivationStep[] }

const NAMES = ['keccakHelper', 'verifier', 'vault'] as const;

/** Validates the published activation file. Throws on anything unexpected. */
export function parseActivation(raw: unknown): ActivationFile {
  const o = raw as Partial<ActivationFile> | null;
  if (!o || o.version !== 1) throw new Error('Unknown activation file version.');
  if (!isHex(o.salt) || o.salt.length !== 66) throw new Error('Activation file has a bad salt.');
  if (!o.proxy || !isAddress(o.proxy, { strict: false }) || o.proxy.toLowerCase() !== CREATE2_PROXY.toLowerCase()) throw new Error('Activation file uses an unexpected CREATE2 proxy.');
  if (!o.vault || !isAddress(o.vault, { strict: false })) throw new Error('Activation file has a bad vault address.');
  const steps = o.steps;
  if (!Array.isArray(steps) || steps.length !== 3) throw new Error('Activation file needs three steps.');
  steps.forEach((s, i) => {
    if (s.name !== NAMES[i]) throw new Error(`Activation step ${i + 1} should be ${NAMES[i]}.`);
    if (!isAddress(s.address, { strict: false }) || !isHex(s.initCode) || s.initCode.length < 10) throw new Error(`Activation step ${s.name} is malformed.`);
  });
  const vault = getAddress(o.vault);
  if (getAddress(steps[2]!.address) !== vault) throw new Error('Activation file: the last step is not the vault.');
  return { version: 1, salt: o.salt, proxy: getAddress(o.proxy), vault, steps: steps.map((s) => ({ name: s.name, address: getAddress(s.address), initCode: s.initCode })) };
}

export async function hasCode(pub: PublicClient, address: Address): Promise<boolean> {
  const code = await pub.getCode({ address });
  return !!code && code !== '0x';
}

export interface Check { id: 'chain' | 'proxy' | 'opcodes'; ok: boolean; detail: string }

/** Read-only checks before anything is sent: right chain, the CREATE2 proxy exists, MCOPY works. */
export async function preflight(pub: PublicClient, expectedChainId: number): Promise<Check[]> {
  const out: Check[] = [];
  try {
    const id = await pub.getChainId();
    out.push({ id: 'chain', ok: id === expectedChainId, detail: id === expectedChainId ? `Chain ID ${id}` : `The RPC answers with chain ID ${id}, expected ${expectedChainId}.` });
  } catch {
    out.push({ id: 'chain', ok: false, detail: 'The public RPC did not answer.' });
    return out;
  }
  try {
    const ok = await hasCode(pub, CREATE2_PROXY);
    out.push({ id: 'proxy', ok, detail: ok ? 'CREATE2 proxy found.' : 'This chain has no CREATE2 proxy at the standard address, so the vault would get a different address. Deploy that proxy first.' });
  } catch {
    out.push({ id: 'proxy', ok: false, detail: 'Could not read the CREATE2 proxy.' });
  }
  try {
    const res = await pub.call({ data: MCOPY_PROBE });
    const ok = res.data === '0x01';
    out.push({ id: 'opcodes', ok, detail: ok ? 'Cancun opcodes work.' : 'This chain does not run the Cancun opcodes the ML-DSA verifier needs.' });
  } catch {
    out.push({ id: 'opcodes', ok: false, detail: 'This chain does not run the Cancun opcodes the ML-DSA verifier needs.' });
  }
  return out;
}

export interface ActivationResult { deployed: Record<string, Address>; vaultBlock?: bigint }

/**
 * Sends the missing steps one at a time from the user's wallet. Steps whose code already exists are skipped,
 * so it is safe to run again after a failure or when someone else already did part of it.
 */
export async function activateChain(pub: PublicClient, wallet: WalletClient, file: ActivationFile, log: (message: string) => void = () => {}): Promise<ActivationResult> {
  if (!wallet.account) throw new Error('Connect a wallet first.');
  const checks = await preflight(pub, await pub.getChainId());
  const proxy = checks.find((c) => c.id === 'proxy');
  if (proxy && !proxy.ok) throw new Error(proxy.detail);
  const deployed: Record<string, Address> = {};
  let vaultBlock: bigint | undefined;
  for (const step of file.steps) {
    if (await hasCode(pub, step.address)) {
      log(`${step.name}: already there`);
      deployed[step.name] = step.address;
      continue;
    }
    const data = concatHex([file.salt, step.initCode]);
    log(`${step.name}: confirm in your wallet`);
    const gas = await pub.estimateGas({ account: wallet.account, to: file.proxy, data });
    const hash = await wallet.sendTransaction({ account: wallet.account, to: file.proxy, data, gas: (gas * 12n) / 10n, chain: wallet.chain ?? null });
    log(`${step.name}: waiting for the chain`);
    const receipt = await pub.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error(`${step.name}: the transaction failed (${hash}).`);
    if (!(await hasCode(pub, step.address))) throw new Error(`${step.name}: no code at the expected address after deployment.`);
    if (step.name === 'vault') vaultBlock = receipt.blockNumber;
    deployed[step.name] = step.address;
    log(`${step.name}: done`);
  }
  return { deployed, vaultBlock };
}

/** Remembers the block the vault was activated in, so market discovery on this browser starts there. */
export function rememberVaultBlock(chainId: number, block: bigint): void {
  try { window.localStorage.setItem(`nullpools.vaultblock.${chainId}`, block.toString()); } catch { /* storage unavailable */ }
}
