/**
 * A تسميع range: one or more stretches of ayat, each inside one surah, recited
 * in the order given (forwards, or backwards from An-Nas the way many learners
 * memorise). Pure helpers, so they are unit-tested.
 *
 * In an address (?r=…) the parts are comma separated:
 * - `114`      the whole surah;
 * - `114-110`  whole surahs from 114 down to 110 (or up, when the first is smaller);
 * - `2:1-20`   ayat 1–20 of a surah; `2:5` a single ayah.
 */
import { arNum } from '../../lib/arabic';
import { chapter } from '../../quran/data';

export interface Part {
  s: number;
  /** First ayah, inclusive. */
  a1: number;
  /** Last ayah, inclusive. */
  a2: number;
}

/** Most parts an address may hold (the whole Quran is 114). */
const MAX_PARTS = 300;

const verses = (s: number) => chapter(s).verses;
const isSurah = (s: number) => Number.isInteger(s) && s >= 1 && s <= 114;

/** Whole surahs from `first` to `last`, inclusive, in either direction. */
export function surahRun(first: number, last: number): Part[] {
  const step = first <= last ? 1 : -1;
  const out: Part[] = [];
  for (let s = first; ; s += step) {
    out.push({ s, a1: 1, a2: verses(s) });
    if (s === last) break;
  }
  return out;
}

/** Parses ?r=… — null when anything in it is not a real surah or ayah. */
export function parseRange(r: string | undefined | null): Part[] | null {
  const src = (r ?? '').replace(/\s+/g, '');
  if (!src) return null;
  const out: Part[] = [];
  for (const token of src.split(',')) {
    let m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(token);
    if (m) {
      const a = Number(m[1]);
      const b = m[2] === undefined ? a : Number(m[2]);
      if (!isSurah(a) || !isSurah(b)) return null;
      out.push(...surahRun(a, b));
    } else {
      m = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(token);
      if (!m) return null;
      const s = Number(m[1]);
      if (!isSurah(s)) return null;
      const a1 = Number(m[2]);
      const a2 = m[3] === undefined ? a1 : Number(m[3]);
      if (a1 < 1 || a2 < a1 || a2 > verses(s)) return null;
      out.push({ s, a1, a2 });
    }
    if (out.length > MAX_PARTS) return null;
  }
  return out;
}

const whole = (p: Part) => p.a1 === 1 && p.a2 === verses(p.s);

/** The address form of a range: runs of whole surahs written as `first-last`. */
export function formatRange(parts: readonly Part[]): string {
  const out: string[] = [];
  for (let i = 0; i < parts.length; ) {
    const p = parts[i];
    if (!whole(p)) {
      out.push(p.a1 === p.a2 ? `${p.s}:${p.a1}` : `${p.s}:${p.a1}-${p.a2}`);
      i++;
      continue;
    }
    // Extend over whole surahs that keep stepping by one in the same direction.
    let j = i + 1;
    const step = parts[j] && whole(parts[j]) ? parts[j].s - p.s : 0;
    if (step === 1 || step === -1) {
      while (parts[j] && whole(parts[j]) && parts[j].s - parts[j - 1].s === step) j++;
    }
    out.push(j - i > 1 ? `${p.s}-${parts[j - 1].s}` : `${p.s}`);
    i = j;
  }
  return out.join(',');
}

/** Number of ayat in the range. */
export const rangeTotal = (parts: readonly Part[]) => parts.reduce((n, p) => n + p.a2 - p.a1 + 1, 0);

/** Position (1-based) of each part's first ayah. */
export function partStarts(parts: readonly Part[]): number[] {
  const out: number[] = [];
  let pos = 1;
  for (const p of parts) {
    out.push(pos);
    pos += p.a2 - p.a1 + 1;
  }
  return out;
}

/** The part and ayah at a position (1 ≤ pos ≤ total). */
export function ayahAt(parts: readonly Part[], starts: readonly number[], pos: number): { i: number; s: number; a: number } {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  const p = parts[lo];
  return { i: lo, s: p.s, a: p.a1 + pos - starts[lo] };
}

/** Distinct surahs in the range. */
export const surahCount = (parts: readonly Part[]) => new Set(parts.map((p) => p.s)).size;

function partLabel(p: Part): string {
  const name = chapter(p.s).ar;
  if (whole(p)) return name;
  return p.a1 === p.a2 ? `${name} (${arNum(p.a1)})` : `${name} (${arNum(p.a1)}–${arNum(p.a2)})`;
}

/**
 * "سورة الملك كاملة"، "سورة النبأ: الآيات ١–١٦"، "الناس، الفلق"،
 * and for longer ranges "من سورة الناس إلى سورة النبأ".
 */
export function rangeTitle(parts: readonly Part[]): string {
  if (!parts.length) return '';
  if (parts.length === 1) {
    const p = parts[0];
    const name = `سورة ${chapter(p.s).ar}`;
    if (whole(p)) return `${name} كاملة`;
    return p.a1 === p.a2 ? `${name}: الآية ${arNum(p.a1)}` : `${name}: الآيات ${arNum(p.a1)}–${arNum(p.a2)}`;
  }
  if (parts.length <= 3) return parts.map(partLabel).join('، ');
  const first = parts[0];
  const last = parts[parts.length - 1];
  const from = first.a1 === 1 ? `سورة ${chapter(first.s).ar}` : `سورة ${chapter(first.s).ar} الآية ${arNum(first.a1)}`;
  const to = last.a2 === verses(last.s) ? `سورة ${chapter(last.s).ar}` : `سورة ${chapter(last.s).ar} الآية ${arNum(last.a2)}`;
  return `من ${from} إلى ${to}`;
}
