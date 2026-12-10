/**
 * «أسماء الله الحسنى» — built by scripts/build-asma.mjs into public/data/asma.json
 * and fetched on demand (the service worker keeps /data/ for offline use).
 * The order and the explanations are al-Khaṭṭābī's («شأن الدعاء»); each
 * explanation is a verbatim, shortened piece of his entry for that name.
 */
import { normalizeArabic, parseArNum } from '../../lib/arabic';
import { fetchJSON } from '../../lib/net';

export interface AsmaName {
  /** Number in al-Khaṭṭābī's list: 1 = الله, then the 99 names. */
  n: number;
  /** The name with full tashkeel. */
  name: string;
  /** His words, shortened (one contiguous piece of his entry). */
  text: string;
  /** He explains this name together with that one, in one passage. */
  with?: number;
}

export interface AsmaSource {
  book: string;
  author: string;
  died: number;
  chapter: string;
  corpus: string;
  url: string;
  release: string;
  license: string;
  licenseUrl: string;
}

export interface AsmaData {
  source: AsmaSource;
  names: AsmaName[];
}

let pending: Promise<AsmaData> | null = null;

export function loadAsma(): Promise<AsmaData> {
  pending ??= fetchJSON<AsmaData>('/data/asma.json').catch((e: unknown) => {
    pending = null; // let the next visit retry (e.g. it was offline)
    throw e;
  });
  return pending;
}

/** Letters-only key: no tashkeel, one alef, and «الرؤوف» = «الرءوف» = «الرؤف». */
export function asmaKey(s: string): string {
  return normalizeArabic(s).replace(/ء/g, '').replace(/و+/g, 'و');
}

/**
 * Names matching the query, best first: the exact name, then names that start
 * with it, then names that contain it. A number (١٢ or 12) finds that entry.
 */
export function searchAsma(names: AsmaName[], query: string): AsmaName[] {
  const q = query.trim();
  if (!q) return names;
  if (/^[0-9٠-٩۰-۹]+$/.test(q)) {
    const n = parseArNum(q);
    return names.filter((x) => x.n === n);
  }
  const key = asmaKey(q);
  if (!key) return names;
  const bare = key.replace(/^ال/, '');
  const rank = (x: AsmaName) => {
    const k = asmaKey(x.name);
    if (k === key || k === `ال${bare}`) return 0;
    if (k.startsWith(key) || k.startsWith(`ال${bare}`)) return 1;
    return k.includes(key) || k.includes(bare) ? 2 : -1;
  };
  return names
    .map((x) => ({ x, r: rank(x) }))
    .filter((h) => h.r >= 0)
    .sort((a, b) => a.r - b.r || a.x.n - b.x.n)
    .map((h) => h.x);
}
