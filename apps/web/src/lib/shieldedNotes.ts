import { buildPoseidon } from 'circomlibjs';

const FIELD_MODULUS = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const TOKEN_DOMAIN = 213743452034235429347870254682760481724437362374603122578111011n;
const NULLIFIER_DOMAIN = 893409328973430093284093402934832309480234093234n;
const META_DOMAIN = 5490348534093485934859304859348593401234848n;
const AUTH_DOMAIN = 319820394829349284092840293840923840203948n;
const NOTE_STORE_PREFIX = 'nullpools:encrypted-notes:v1';
const PBKDF2_ITERATIONS = 250_000;
const TREE_DEPTH = 32;

export type PlonkProof = [
  bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint,
  bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint,
  bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint,
];

export type ShieldedNote = {
  noteId: string;
  wallet: `0x${string}`;
  asset: `0x${string}`;
  tokenSymbol: string;
  decimals: number;
  amount: string;
  packageRoot: string;
  packageNonce: string;
  genuineIndex: number;
  ownerSecrets: string[];
  nullifierSecrets: string[];
  poolId: `0x${string}`;
  creator: `0x${string}`;
  globalRoot?: `0x${string}`;
  leafIndex?: number;
  blockNumber?: string;
  transactionHash?: `0x${string}`;
  status: 'pending' | 'confirmed';
};

type EncryptedNoteEnvelope = {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
};

export type PackageProofResult = {
  packageRoot: bigint;
  proof: PlonkProof;
  packageNonce: string;
  genuineIndex: number;
  ownerSecrets: string[];
  nullifierSecrets: string[];
};

export type UnshieldProofResult = {
  proof: PlonkProof;
  nullifier: bigint;
  authorization: bigint;
};

export type TreeLeaf = {
  leafIndex: number;
  metadataLeaf: string;
  globalRoot?: string;
};

let poseidonInstance: Awaited<ReturnType<typeof buildPoseidon>> | undefined;

function getCrypto() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto.getRandomValues) {
    throw new Error('Secure browser cryptography is required to create or unlock private notes.');
  }
  return globalThis.crypto;
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(encoded: string): Uint8Array {
  const binary = atob(encoded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return Uint8Array.from(bytes).buffer as ArrayBuffer;
}

function bytesToHex(bytes: Uint8Array): string {
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function randomBytes(length: number): Uint8Array {
  return getCrypto().getRandomValues(new Uint8Array(length));
}

function randomField(): bigint {
  const bytes = randomBytes(32);
  let candidate = BigInt(bytesToHex(bytes)) % FIELD_MODULUS;
  if (candidate === 0n) candidate = 1n;
  return candidate;
}

function randomSlot(): number {
  const range = 2 ** 32;
  const acceptedLimit = range - (range % 21);
  const buffer = new Uint32Array(1);
  do {
    getCrypto().getRandomValues(buffer);
  } while (buffer[0] >= acceptedLimit);
  return buffer[0] % 21;
}

function noteStoreKey(chainId: number, vault: string, wallet: string) {
  return `${NOTE_STORE_PREFIX}:${chainId}:${vault.toLowerCase()}:${wallet.toLowerCase()}`;
}

async function deriveEncryptionKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  if (password.length < 12) throw new Error('Use a backup password with at least 12 characters.');
  const material = await getCrypto().subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(password)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return getCrypto().subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptNotes(
  notes: ShieldedNote[],
  password: string,
): Promise<EncryptedNoteEnvelope> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveEncryptionKey(password, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(notes));
  const ciphertext = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plaintext),
  );
  return {
    version: 1,
    salt: base64(salt),
    iv: base64(iv),
    ciphertext: base64(new Uint8Array(ciphertext)),
  };
}

async function decryptEnvelope(envelope: EncryptedNoteEnvelope, password: string): Promise<ShieldedNote[]> {
  if (envelope.version !== 1) throw new Error('This private-note backup version is not supported.');
  const key = await deriveEncryptionKey(password, fromBase64(envelope.salt));
  let plaintext: ArrayBuffer;
  try {
    plaintext = await getCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(fromBase64(envelope.iv)) },
      key,
      toArrayBuffer(fromBase64(envelope.ciphertext)),
    );
  } catch {
    throw new Error('The backup password is incorrect or the encrypted note file is damaged.');
  }
  const decoded: unknown = JSON.parse(new TextDecoder().decode(plaintext));
  if (!Array.isArray(decoded)) throw new Error('The encrypted backup does not contain a note list.');
  return decoded as ShieldedNote[];
}

export async function unlockPrivateNotes(
  chainId: number,
  vault: string,
  wallet: `0x${string}`,
  password: string,
): Promise<ShieldedNote[]> {
  const key = noteStoreKey(chainId, vault, wallet);
  const serialized = localStorage.getItem(key);
  if (!serialized) {
    await savePrivateNotes(chainId, vault, wallet, password, []);
    return [];
  }
  return decryptEnvelope(JSON.parse(serialized) as EncryptedNoteEnvelope, password);
}

export async function savePrivateNotes(
  chainId: number,
  vault: string,
  wallet: `0x${string}`,
  password: string,
  notes: ShieldedNote[],
): Promise<void> {
  const envelope = await encryptNotes(notes, password);
  localStorage.setItem(noteStoreKey(chainId, vault, wallet), JSON.stringify(envelope));
}

export function exportEncryptedNotes(
  chainId: number,
  vault: string,
  wallet: `0x${string}`,
): string {
  const serialized = localStorage.getItem(noteStoreKey(chainId, vault, wallet));
  if (!serialized) throw new Error('There is no encrypted note backup to export.');
  return serialized;
}

export async function importEncryptedNotes(
  chainId: number,
  vault: string,
  wallet: `0x${string}`,
  password: string,
  serialized: string,
): Promise<ShieldedNote[]> {
  let envelope: EncryptedNoteEnvelope;
  try {
    envelope = JSON.parse(serialized) as EncryptedNoteEnvelope;
  } catch {
    throw new Error('The selected file is not a valid encrypted Nullpools backup.');
  }
  const notes = await decryptEnvelope(envelope, password);
  await savePrivateNotes(chainId, vault, wallet, password, notes);
  return notes;
}

async function getPoseidon() {
  poseidonInstance ??= await buildPoseidon();
  return poseidonInstance;
}

async function hash2(left: bigint, right: bigint): Promise<bigint> {
  const poseidon = await getPoseidon();
  return poseidon.F.toObject(poseidon([left, right]));
}

async function chainHash(domain: bigint, values: bigint[]): Promise<bigint> {
  let hash = domain;
  for (const value of values) hash = await hash2(hash, value);
  return hash;
}

function asBigInt(value: string | number | bigint): bigint {
  return BigInt(value);
}

function publicBaseUrl(): string {
  const configured = import.meta.env.VITE_NULLPOOLS_ZK_ASSET_BASE_URL as string | undefined;
  if (configured) return configured.endsWith('/') ? configured : `${configured}/`;
  return `${import.meta.env.BASE_URL}zk/`;
}

function parsePlonkCallData(serialized: string): { proof: PlonkProof; publicSignals: bigint[] } {
  const separator = serialized.indexOf('][');
  if (separator < 0) throw new Error('The ZK prover returned malformed Solidity proof data.');
  const parse = (chunk: string) => chunk
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .split(',')
    .map((entry) => BigInt(entry.trim().replace(/^"|"$/g, '')));
  const proof = parse(serialized.slice(0, separator + 1));
  const publicSignals = parse(serialized.slice(separator + 1));
  if (proof.length !== 24) throw new Error(`Unexpected PLONK proof length: ${proof.length}.`);
  return { proof: proof as PlonkProof, publicSignals };
}

async function prove(
  circuitName: 'NullTokenPackageValidity' | 'NullTokenUnshield',
  input: Record<string, unknown>,
) {
  const snarkjs = await import('snarkjs');
  const base = publicBaseUrl();
  const { proof, publicSignals } = await snarkjs.plonk.fullProve(
    input,
    `${base}${circuitName}.wasm`,
    `${base}${circuitName}.zkey`,
  );
  const serialized = await snarkjs.plonk.exportSolidityCallData(proof, publicSignals);
  const parsed = parsePlonkCallData(serialized);
  return { proof: parsed.proof, publicSignals: parsed.publicSignals };
}

export async function createPackageProof(args: {
  asset: string;
  chainId: number;
  vault: string;
}): Promise<PackageProofResult> {
  const packageNonce = randomField();
  const genuineIndex = randomSlot();
  const ownerSecrets = Array.from({ length: 21 }, () => randomField());
  const nullifierSecrets = Array.from({ length: 21 }, () => randomField());
  const genuine = Array.from({ length: 21 }, (_, index) => index === genuineIndex ? 1 : 0);

  const input = {
    packageRoot: '0',
    asset: asBigInt(args.asset).toString(),
    chainId: args.chainId.toString(),
    vault: asBigInt(args.vault).toString(),
    packageNonce: packageNonce.toString(),
    genuine: genuine.map(String),
    ownerSecret: ownerSecrets.map(String),
    nullifierSecret: nullifierSecrets.map(String),
  };
  const result = await prove('NullTokenPackageValidity', input);
  if (result.publicSignals.length !== 4) throw new Error('The package proof returned an unexpected public input count.');

  return {
    packageRoot: result.publicSignals[0],
    proof: result.proof,
    packageNonce: packageNonce.toString(),
    genuineIndex,
    ownerSecrets: ownerSecrets.map(String),
    nullifierSecrets: nullifierSecrets.map(String),
  };
}

export async function derivePackageNullifier(note: ShieldedNote, vault: string, chainId: number): Promise<bigint> {
  const ownerIndex = note.genuineIndex;
  const nullifierSecret = asBigInt(note.nullifierSecrets[ownerIndex]);
  const packageRoot = asBigInt(note.packageRoot);
  const asset = asBigInt(note.asset);
  return chainHash(NULLIFIER_DOMAIN, [
    packageRoot,
    nullifierSecret,
    asset,
    BigInt(chainId),
    asBigInt(vault),
  ]);
}

async function metadataLeaf(args: {
  note: ShieldedNote;
  vault: string;
  chainId: number;
}): Promise<bigint> {
  const poolId = BigInt(args.note.poolId);
  return chainHash(META_DOMAIN, [
    asBigInt(args.note.packageRoot),
    asBigInt(args.note.asset),
    asBigInt(args.note.amount),
    asBigInt(args.note.creator),
    poolId >> 128n,
    poolId & ((1n << 128n) - 1n),
    BigInt(args.chainId),
    asBigInt(args.vault),
  ]);
}

async function buildMerklePath(leaves: TreeLeaf[], leafIndex: number) {
  if (!Number.isInteger(leafIndex) || leafIndex < 0 || leafIndex >= 2 ** TREE_DEPTH) {
    throw new Error('This note has an invalid package-tree index.');
  }
  const byIndex = new Map<number, bigint>();
  for (const leaf of leaves) {
    if (!Number.isInteger(leaf.leafIndex) || leaf.leafIndex < 0 || byIndex.has(leaf.leafIndex)) {
      throw new Error('The package event index is invalid or duplicated.');
    }
    if (leaf.leafIndex > leafIndex) continue;
    byIndex.set(leaf.leafIndex, asBigInt(leaf.metadataLeaf));
  }
  for (let index = 0; index <= leafIndex; index += 1) {
    if (!byIndex.has(index)) throw new Error('The onchain package history is incomplete; refresh the wallet history.');
  }

  const pathElements: bigint[] = [];
  const treeIndexBits: bigint[] = [];
  let nodes = new Map(byIndex);
  let zero = 0n;
  let targetIndex = leafIndex;

  for (let level = 0; level < TREE_DEPTH; level += 1) {
    pathElements.push(nodes.get(targetIndex ^ 1) ?? zero);
    treeIndexBits.push(BigInt(targetIndex & 1));
    const parentIndexes = new Set(Array.from(nodes.keys(), (index) => Math.floor(index / 2)));
    const next = new Map<number, bigint>();
    for (const parentIndex of parentIndexes) {
      const left = nodes.get(parentIndex * 2) ?? zero;
      const right = nodes.get(parentIndex * 2 + 1) ?? zero;
      next.set(parentIndex, await hash2(left, right));
    }
    nodes = next;
    zero = await hash2(zero, zero);
    targetIndex = Math.floor(targetIndex / 2);
  }

  return { root: nodes.get(0) ?? zero, pathElements, treeIndexBits };
}

export async function createUnshieldProof(args: {
  note: ShieldedNote;
  recipient: string;
  chainId: number;
  vault: string;
  treeLeaves: TreeLeaf[];
}): Promise<UnshieldProofResult> {
  const note = args.note;
  if (note.status !== 'confirmed' || note.leafIndex === undefined || !note.globalRoot) {
    throw new Error('This package has not been confirmed onchain yet.');
  }
  if (!note.amount || note.amount === '0') throw new Error('The confirmed package amount is missing.');
  const genuine = Array.from({ length: 21 }, (_, index) => index === note.genuineIndex ? 1 : 0);
  if (note.ownerSecrets.length !== 21 || note.nullifierSecrets.length !== 21) {
    throw new Error('The encrypted note is incomplete; restore a valid backup before spending it.');
  }

  const calculatedMetadataLeaf = await metadataLeaf({ note, vault: args.vault, chainId: args.chainId });
  const leafForPath = args.treeLeaves.find((leaf) => leaf.leafIndex === note.leafIndex);
  if (!leafForPath || asBigInt(leafForPath.metadataLeaf) !== calculatedMetadataLeaf) {
    throw new Error('The private note does not match the onchain package record.');
  }
  const { root, pathElements, treeIndexBits } = await buildMerklePath(args.treeLeaves, note.leafIndex);
  if (leafForPath.globalRoot && root !== asBigInt(leafForPath.globalRoot)) {
    throw new Error('The reconstructed package tree does not match the onchain root.');
  }

  const nullifier = await derivePackageNullifier(note, args.vault, args.chainId);
  const ownerSecret = asBigInt(note.ownerSecrets[note.genuineIndex]);
  const poolId = BigInt(note.poolId);
  const poolIdHigh = poolId >> 128n;
  const poolIdLow = poolId & ((1n << 128n) - 1n);
  const recipient = asBigInt(args.recipient);
  const authorization = await chainHash(AUTH_DOMAIN, [
    ownerSecret,
    nullifier,
    asBigInt(note.asset),
    asBigInt(note.amount),
    asBigInt(note.creator),
    poolIdHigh,
    poolIdLow,
    recipient,
    BigInt(args.chainId),
  ]);
  const input = {
    globalRoot: root.toString(),
    packageRoot: asBigInt(note.packageRoot).toString(),
    asset: asBigInt(note.asset).toString(),
    grossAmount: asBigInt(note.amount).toString(),
    creator: asBigInt(note.creator).toString(),
    poolIdHigh: poolIdHigh.toString(),
    poolIdLow: poolIdLow.toString(),
    recipient: recipient.toString(),
    chainId: args.chainId.toString(),
    vault: asBigInt(args.vault).toString(),
    packageNullifier: nullifier.toString(),
    spendAuthorization: authorization.toString(),
    packageNonce: note.packageNonce,
    genuine: genuine.map(String),
    ownerSecret: note.ownerSecrets,
    nullifierSecret: note.nullifierSecrets,
    treeIndexBits: treeIndexBits.map(String),
    pathElements: pathElements.map(String),
  };
  const result = await prove('NullTokenUnshield', input);
  if (result.publicSignals.length !== 12) throw new Error('The unshield proof returned an unexpected public input count.');
  if (
    result.publicSignals[1] !== asBigInt(note.packageRoot)
    || result.publicSignals[10] !== nullifier
    || result.publicSignals[11] !== authorization
  ) {
    throw new Error('The generated unshield proof is not bound to this note and recipient.');
  }

  return { proof: result.proof, nullifier, authorization };
}
