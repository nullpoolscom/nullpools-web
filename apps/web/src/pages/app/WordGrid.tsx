import { Eye, EyeOff } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { WORDSET, WORD_COUNT as COUNT, deadEnd, suggest, tokenize } from './wordTools';

/**
 * 24 numbered boxes for the recovery words, one word per box.
 * Pasting a phrase anywhere fills every box. Space or Enter jumps to the next box, and each word is checked against the word list as it is typed.
 * Nothing here touches the network: the word list ships inside the app.
 */
export function WordGrid({ words, onChange, disabled }: { words: string[]; onChange: (next: string[]) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);

  const focusAt = (i: number) => { const el = refs.current[Math.max(0, Math.min(COUNT - 1, i))]; el?.focus(); el?.select(); };

  /** Writes `tokens` into the boxes starting at `from`, then moves focus to the box after the last one written. */
  const fill = (from: number, tokens: string[]) => {
    const next = words.slice();
    let i = from;
    for (const t of tokens) { if (i >= COUNT) break; next[i] = t; i += 1; }
    onChange(next);
    window.setTimeout(() => focusAt(Math.min(i, COUNT - 1)), 0);
  };

  const setOne = (i: number, raw: string) => {
    const tokens = tokenize(raw);
    const endsWithSpace = /[\s,;]$/.test(raw);
    if (tokens.length === 0) { const next = words.slice(); next[i] = ''; onChange(next); return; }
    if (tokens.length === 1 && !endsWithSpace) { const next = words.slice(); next[i] = tokens[0]; onChange(next); return; }
    fill(i, tokens);
  };

  const onPaste = (i: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const tokens = tokenize(e.clipboardData.getData('text'));
    if (tokens.length < 2) return;
    e.preventDefault();
    fill(tokens.length >= 12 ? 0 : i, tokens);
  };

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); focusAt(i + 1); }
    else if (e.key === 'Backspace' && !words[i]) { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) { e.preventDefault(); focusAt(i - 1); }
    else if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) { e.preventDefault(); focusAt(i + 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(i + 4); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(i - 4); }
  };

  const typed = focused != null ? (words[focused] ?? '') : '';
  const suggestions = useMemo(() => suggest(typed), [typed]);
  const filled = words.filter(Boolean).length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold tracking-wide text-[#b5aecb]">Recovery words <span className="font-normal text-[#8b8499]">· {filled} of {COUNT}</span></span>
        <button type="button" className="inline-flex items-center gap-1.5 text-[11px] text-[#8b8499] hover:text-[#cfc8e4]" onClick={() => setHidden((v) => !v)}>{hidden ? <Eye size={13} /> : <EyeOff size={13} />}{hidden ? 'Show words' : 'Hide words'}</button>
      </div>
      <ol className="np-wgrid" aria-label="Recovery words">
        {Array.from({ length: COUNT }, (_, i) => {
          const v = words[i] ?? '';
          const bad = deadEnd(v) || (v !== '' && focused !== i && !WORDSET.has(v));
          const ok = v !== '' && WORDSET.has(v);
          return (
            <li key={i} className="np-wcell" data-bad={bad} data-ok={ok} data-focus={focused === i}>
              <label>
                <span className="np-wnum">{i + 1}</span>
                <input
                  ref={(el) => { refs.current[i] = el; }}
                  type="text"
                  name={`np-word-${i + 1}`}
                  aria-label={`Word ${i + 1}`}
                  disabled={disabled}
                  value={v}
                  style={hidden && focused !== i ? ({ WebkitTextSecurity: 'disc' } as React.CSSProperties) : undefined}
                  autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} inputMode="text" enterKeyHint="next"
                  data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other"
                  onFocus={() => setFocused(i)}
                  onBlur={() => setFocused((f) => (f === i ? null : f))}
                  onChange={(e) => setOne(i, e.target.value)}
                  onPaste={(e) => onPaste(i, e)}
                  onKeyDown={(e) => onKeyDown(i, e)}
                />
              </label>
            </li>
          );
        })}
      </ol>
      <div className="np-wsuggest" aria-live="polite">
        {suggestions.length > 0
          ? suggestions.map((w) => <button key={w} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => focused != null && fill(focused, [w])}>{w}</button>)
          : <span>Paste all {COUNT} words into any box, or type one word per box. Space moves to the next box.</span>}
      </div>
    </div>
  );
}
