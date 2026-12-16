import { concatHex, encodeAbiParameters, getCreate2Address, keccak256, parseAbi, parseAbiParameters, type Address, type Hex, type PublicClient, type WalletClient } from 'viem';
import { CREATE2_PROXY } from './activation';
import { NATIVE_TOKEN } from './abi';
import { FORWARDER_CREATION_CODE } from './forwarderCode';

/**
 * Deposit by transfer. Each (account, token) pair has its own address, fixed by CREATE2 through the standard
 * deployment proxy. Funds can be sent there before any code exists. Deploying the forwarder, or calling
 * `sweep()` once it exists, moves everything into the vault for that account. Anyone can do either.
 */
const forwarderAbi = parseAbi(['function sweep()']);

export const forwarderSalt = (account: Hex, token: Address): Hex =>
  keccak256(encodeAbiParameters(parseAbiParameters('bytes32, address'), [account, token]));

export function forwarderInitCode(vault: Address, account: Hex, token: Address): Hex {
  return concatHex([FORWARDER_CREATION_CODE, encodeAbiParameters(parseAbiParameters('address, bytes32, address'), [vault, account, token])]);
}

export function forwarderAddress(vault: Address, account: Hex, token: Address): Address {
  return getCreate2Address({ from: CREATE2_PROXY, salt: forwarderSalt(account, token), bytecodeHash: keccak256(forwarderInitCode(vault, account, token)) });
}

/** What is waiting at the address, and whether the forwarder contract exists yet. */
export async function forwarderState(pub: PublicClient, p: { vault: Address; account: Hex; token: Address }): Promise<{ address: Address; waiting: bigint; deployed: boolean }> {
  const address = forwarderAddress(p.vault, p.account, p.token);
  const [code, waiting] = await Promise.all([
    pub.getCode({ address }),
    p.token.toLowerCase() === NATIVE_TOKEN
      ? pub.getBalance({ address })
      : pub.readContract({ address: p.token, abi: parseAbi(['function balanceOf(address) view returns (uint256)']), functionName: 'balanceOf', args: [address] }),
  ]);
  return { address, waiting, deployed: !!code && code !== '0x' };
}

/** Moves what is waiting into the vault. Deploys the forwarder first when it does not exist yet. */
export async function sweepForwarder(pub: PublicClient, wallet: WalletClient, p: { vault: Address; account: Hex; token: Address; owner: Address; deployed: boolean }): Promise<Hex> {
  const hash = p.deployed
    ? await wallet.writeContract({ address: forwarderAddress(p.vault, p.account, p.token), abi: forwarderAbi, functionName: 'sweep', account: p.owner, chain: wallet.chain ?? null })
    : await wallet.sendTransaction({ to: CREATE2_PROXY, data: concatHex([forwarderSalt(p.account, p.token), forwarderInitCode(p.vault, p.account, p.token)]), account: p.owner, chain: wallet.chain ?? null });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The sweep reverted. Your funds are still at the deposit address.');
  return hash;
}
