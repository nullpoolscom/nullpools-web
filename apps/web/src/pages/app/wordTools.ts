import { wordlist } from '@scure/bip39/wordlists/english.js';

export const WORDSET = new Set<string>(wordlist);
export const WORD_COUNT = 24;

/** Splits pasted or typed text into lowercase words. */
export function tokenize(text: string): string[] {
  return text.toLowerCase().split(/[\s,;]+/).filter(Boolean);
}

/** True when no word in the list starts with `v`, so the entry can never become a valid word. */
export function deadEnd(v: string): boolean {
  if (!v || WORDSET.has(v)) return false;
  return !wordlist.some((w) => w.startsWith(v));
}

/** Words in the list that start with `prefix`, at most `limit`. */
export function suggest(prefix: string, limit = 6): string[] {
  return prefix.length >= 2 && !WORDSET.has(prefix) ? wordlist.filter((w) => w.startsWith(prefix)).slice(0, limit) : [];
}

/** The recovery phrase as a single string if all 24 boxes hold valid words, otherwise an empty string. */
export function joinWords(words: string[]): string {
  const w = words.slice(0, WORD_COUNT);
  return w.length === WORD_COUNT && w.every((x) => x && WORDSET.has(x)) ? w.join(' ') : '';
}

export function emptyWords(): string[] {
  return Array.from({ length: WORD_COUNT }, () => '');
}

/** Picks `n` wrong words from the word list, none of which is in `exclude`. */
export function decoys(n: number, exclude: Set<string>): string[] {
  const out = new Set<string>();
  const buf = new Uint32Array(1);
  while (out.size < n) {
    crypto.getRandomValues(buf);
    const w = wordlist[buf[0] % wordlist.length];
    if (!exclude.has(w)) out.add(w);
  }
  return [...out];
}

export function shuffled<T>(xs: T[]): T[] {
  const a = xs.slice();
  const buf = new Uint32Array(1);
  for (let i = a.length - 1; i > 0; i -= 1) { crypto.getRandomValues(buf); const j = buf[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
