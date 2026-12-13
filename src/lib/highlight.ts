/**
 * Search terms and highlighting shared by the hadith books and the seerah: every term
 * must appear in the text (after normalising), and the hits are marked on the original,
 * diacritised text.
 */
import { normalizeArabic, stripDiacritics } from './arabic';

/** Normalised search terms (each must appear somewhere in the text). */
export function queryTerms(query: string): string[] {
  return normalizeArabic(query)
    .split(' ')
    .filter((t) => t.length > 0);
}

export function matches(normText: string, terms: string[]): boolean {
  if (!terms.length) return false;
  for (const t of terms) if (!normText.includes(t)) return false;
  return true;
}

// ── Highlighting ──────────────────────────────────────────────────────────

const FOLD: Record<string, string> = {
  إ: 'ا',
  أ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ة: 'ه',
  ى: 'ي',
  ؤ: 'و',
  ئ: 'ي',
};

/**
 * Splits `text` into plain and highlighted pieces for the given normalised
 * terms. Works on the original (diacritised) text by mapping every normalised
 * character back to its position, so marks stay attached to their letters.
 */
export function highlight(text: string, terms: string[]): { t: string; hit: boolean }[] {
  if (!terms.length) return [{ t: text, hit: false }];
  let norm = '';
  const map: number[] = [];
  let lastSpace = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (!lastSpace) {
        norm += ' ';
        map.push(i);
      }
      lastSpace = true;
      continue;
    }
    if (!stripDiacritics(ch)) continue;
    norm += (FOLD[ch] ?? ch).toLowerCase();
    map.push(i);
    lastSpace = false;
  }
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const at = norm.indexOf(term, from);
      if (at < 0) break;
      const s = map[at];
      let e = map[at + term.length - 1] + 1;
      // Include the marks that follow the last letter.
      while (e < text.length && !stripDiacritics(text[e]) && !/\s/.test(text[e])) e++;
      ranges.push([s, e]);
      from = at + term.length;
    }
  }
  if (!ranges.length) return [{ t: text, hit: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  const out: { t: string; hit: boolean }[] = [];
  let pos = 0;
  for (const [s, e] of merged) {
    if (s > pos) out.push({ t: text.slice(pos, s), hit: false });
    out.push({ t: text.slice(s, e), hit: true });
    pos = e;
  }
  if (pos < text.length) out.push({ t: text.slice(pos), hit: false });
  return out;
}
