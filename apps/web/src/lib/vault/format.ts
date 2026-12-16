import { formatUnits, parseUnits } from 'viem';

/** Parses a user-typed decimal amount; returns null when it is empty, malformed or has too many decimals. */
export function parseAmount(text: string, decimals: number): bigint | null {
  const t = text.trim();
  if (!/^\d*\.?\d*$/.test(t) || t === '' || t === '.') return null;
  const [, frac = ''] = t.split('.');
  if (frac.length > decimals) return null;
  try {
    const v = parseUnits(t, decimals);
    return v > 0n ? v : null;
  } catch {
    return null;
  }
}

export function formatAmount(value: bigint, decimals: number, maxFraction = 6): string {
  const n = Number(formatUnits(value, decimals));
  if (value === 0n) return '0';
  if (n < 10 ** -maxFraction) return `<${(10 ** -maxFraction).toFixed(maxFraction)}`;
  return n.toLocaleString('en-US', { maximumFractionDigits: n < 1 ? maxFraction : Math.min(maxFraction, 4) });
}

export const shortHex = (v: string, head = 6, tail = 4) => (v.length > head + tail + 2 ? `${v.slice(0, head + 2)}…${v.slice(-tail)}` : v);
