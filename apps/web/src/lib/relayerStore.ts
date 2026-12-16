import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Address, Hex } from 'viem';

const KEY_STORAGE = 'nullpools.relayer.key.v1';
const CHAINS_STORAGE = 'nullpools.relayer.chains.v1';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable; state stays in memory for this visit */
  }
}

export function loadRelayerKey(): Hex | null {
  const value = read(KEY_STORAGE);
  return value && /^0x[0-9a-fA-F]{64}$/.test(value) ? (value as Hex) : null;
}

export function createRelayerKey(): Hex {
  const key = generatePrivateKey();
  write(KEY_STORAGE, key);
  return key;
}

export function deleteRelayerKey(): void {
  write(KEY_STORAGE, null);
  write(CHAINS_STORAGE, null);
}

export function relayerAddress(key: Hex): Address {
  return privateKeyToAccount(key).address;
}

export function loadSelectedChains(): string[] {
  try {
    const parsed: unknown = JSON.parse(read(CHAINS_STORAGE) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSelectedChains(ids: readonly string[]): void {
  write(CHAINS_STORAGE, JSON.stringify(ids));
}
