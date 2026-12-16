import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

/** The shadow account's only secret is a 32-byte seed, shown to the user as 24 words. */
export function seedToWords(seed: Uint8Array): string {
  return entropyToMnemonic(seed, wordlist);
}

export function wordsToSeed(words: string): Uint8Array {
  const normalized = words.trim().toLowerCase().split(/\s+/).join(' ');
  if (!validateMnemonic(normalized, wordlist)) throw new Error('These words are not a valid recovery phrase.');
  const entropy = mnemonicToEntropy(normalized, wordlist);
  if (entropy.length !== 32) throw new Error('Recovery phrases must have 24 words.');
  return entropy;
}

export interface SealedSeed {
  v: 1;
  salt: string;
  iv: string;
  iterations: number;
  data: string;
}

const ITERATIONS = 600_000;
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

async function keyFrom(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase) as Uint8Array<ArrayBuffer>, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts the seed with a passphrase so what sits in browser storage is useless on its own. */
export async function sealSeed(seed: Uint8Array, passphrase: string, iterations = ITERATIONS): Promise<SealedSeed> {
  if (passphrase.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(passphrase, salt, iterations);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new Uint8Array(seed)));
  return { v: 1, salt: b64(salt), iv: b64(iv), iterations, data: b64(data) };
}

export async function openSeed(sealed: SealedSeed, passphrase: string): Promise<Uint8Array> {
  try {
    const key = await keyFrom(passphrase, unb64(sealed.salt), sealed.iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.data));
    const seed = new Uint8Array(plain);
    if (seed.length !== 32) throw new Error('bad length');
    return seed;
  } catch {
    throw new Error('Wrong passphrase.');
  }
}

const STORAGE = 'nullpools.shadow.sealed.v1';

export function loadSealed(): SealedSeed | null {
  try {
    const raw = window.localStorage.getItem(STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SealedSeed;
    return parsed.v === 1 && typeof parsed.data === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSealed(sealed: SealedSeed | null): void {
  try {
    if (sealed) window.localStorage.setItem(STORAGE, JSON.stringify(sealed));
    else window.localStorage.removeItem(STORAGE);
  } catch {
    /* storage unavailable */
  }
}
