import { isAddress, type Address } from 'viem';

// The relayer key never touches this site. Only the PUBLIC address (for balance checks) and the
// chain selection (for the generated config) are remembered, in this browser only.
const ADDRESS_STORAGE = 'nullpools.relayer.address.v2';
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

export function loadRelayerAddress(): Address | null {
  const v = read(ADDRESS_STORAGE);
  return v && isAddress(v, { strict: false }) ? (v as Address) : null;
}

export function saveRelayerAddress(address: Address | null): void {
  write(ADDRESS_STORAGE, address);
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

/** Removes the legacy in-browser burner key written by an earlier version of this page. */
export function purgeLegacyKey(): void {
  write('nullpools.relayer.key.v1', null);
}
