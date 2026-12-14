import { fetchJSON } from '../lib/net';
import type { MushafPageData } from './data';

/**
 * «معاني الكلمات»: the meanings of the uncommon words of an ayah, from al-Tibyan (Ibn al-Haim)
 * and Nuzhat al-Qulub (al-Sijistani) in Quranpedia's text, and Ibn Qutayba's Tafsir Gharib
 * al-Quran in OpenITI's (scripts/build-gharib.mjs). An entry covers the words from…to of
 * the ayah, counted in our Hafs text (quran/text).
 */
export type GharibBook = 0 | 1 | 2;
export type GharibEntry = [ayah: number, from: number, to: number, book: GharibBook, meaning: string];

/** One row of the search file: the words are written out, so search needs no other file. */
export type GharibRow = [surah: number, ayah: number, words: string, book: GharibBook, meaning: string];

export interface GharibIndex {
  /** Where books 0 and 1 come from (Quranpedia); book 2 names its own source. */
  source: string;
  url: string;
  version: { meanings: string; nuzha: string };
  books: { name: string; author: string; died: number; editor?: string; source?: string; url?: string; license?: string }[];
  /** Entries per surah (index 0 = surah 1). */
  n: number[];
  /** Ayat whose words the mushaf page splits otherwise: the text words [from, to] under each page word. */
  align: Record<string, [number, number][]>;
}

export const BOOK_SHORT = ['التبيان', 'نزهة القلوب', 'غريب ابن قتيبة'] as const;

/** Ibn Qutayba's text (book 2): the OpenITI file the build reads, and its licence. */
export const QUTAYBA_SOURCE =
  'https://github.com/OpenITI/0300AH/blob/fd63638f690c1989966d9cc7612145fca19d878b/data/0276IbnQutaybaDinawari/0276IbnQutaybaDinawari.GharibQuran/0276IbnQutaybaDinawari.GharibQuran.Shamela0003259-ara1';
export const CC_BY_NC_SA = 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar';

export const gharibIndex = () => fetchJSON<GharibIndex>('/data/gharib/index.json');
export const gharibSurah = (s: number) => fetchJSON<GharibEntry[]>(`/data/gharib/${s}.json`);
export const gharibRows = () => fetchJSON<GharibRow[]>('/data/gharib/search.json');

/** The words of an ayah as the entries count them (a lone rub' or sajdah sign is not a word). */
export const gharibWords = (verse: string) =>
  verse
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^[۞۩]$/.test(w));

/** Words of the mushaf without the pause signs printed over them. */
export const withoutPauses = (s: string) => s.replace(/[ۖ-ۜ]/g, '');

/** The quoted words of an entry, without the pause signs. */
export const entryWords = (verse: string, from: number, to: number) => withoutPauses(gharibWords(verse).slice(from, to + 1).join(' '));

/** The text words under the page's word `w` (0-based, ayah-number signs not counted). */
export function textWordsOf(ix: Pick<GharibIndex, 'align'>, key: string, w: number): [number, number] {
  return ix.align[key]?.[w] ?? [w, w];
}

/**
 * Each word's place in its ayah on a mushaf page, per line and word (0 for the ayah
 * numbers): from 0 at the ayah's start, or, for an ayah that ends on this page (it may
 * have begun on the page before), from -1 at its end.
 */
export function wordPlaces(d: MushafPageData): number[][] {
  const count = new Map<number, number>();
  const ends = new Set<number>();
  for (const l of d.l) {
    if (l.t !== 'a') continue;
    for (const [, vi, end] of l.w) {
      if (end) ends.add(vi);
      else count.set(vi, (count.get(vi) ?? 0) + 1);
    }
  }
  const seen = new Map<number, number>();
  return d.l.map((l) =>
    l.t !== 'a'
      ? []
      : l.w.map(([, vi, end]) => {
          if (end) return 0;
          const i = seen.get(vi) ?? 0;
          seen.set(vi, i + 1);
          return ends.has(vi) ? i - (count.get(vi) ?? 0) : i;
        }),
  );
}

/** The text words [from, to] under a word tapped on the page (its place as `wordPlaces` gives it). */
export function tappedWords(ix: Pick<GharibIndex, 'align'>, key: string, verse: string, place: number): [number, number] | null {
  const n = ix.align[key]?.length ?? gharibWords(verse).length;
  const w = place < 0 ? n + place : place;
  return w >= 0 && w < n ? textWordsOf(ix, key, w) : null;
}

/** The meanings of one ayah, in the order of its words. */
export const ayahEntries = (list: GharibEntry[], ayah: number) => list.filter((e) => e[0] === ayah);

/** Of an ayah's meanings, those on any of the words from…to. */
export const entriesOn = (list: GharibEntry[], [from, to]: [number, number]) => list.filter((e) => e[1] <= to && e[2] >= from);

// ── Search ────────────────────────────────────────────────────────────────

const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/**
 * Consonants only: the mushaf's spelling and the everyday one differ in long vowels and
 * hamza seats («ٱلصَّلَوٰةَ» / «الصلاة»), so words are compared without them.
 */
export const skeleton = (s: string) =>
  s
    .replace(MARKS, '')
    .replace(/[ءآأؤإئاويىٱ]/g, '')
    .replace(/ة/g, 'ت')
    .replace(/[^ء-ي]/g, '');

/** What may stand before a word in the mushaf but not in the query (the article is «ل» once its alif is gone). */
const PREFIXES = ['', 'ل', 'و', 'ف', 'ب', 'ك', 'ول', 'فل', 'بل', 'كل', 'لل', 'فب', 'وب'];

/** Does a word of the mushaf spell the query word, give or take a prefix (and the article typed in the query)? */
const wordMatches = (word: string, q: string) =>
  ['', 'ل'].some((a) => {
    const core = q.startsWith(a) ? q.slice(a.length) : '';
    return core.length >= 2 && PREFIXES.some((p) => word.startsWith(p) && word.slice(p.length) === core);
  });

/**
 * The entries whose words contain every word of the query (each at least two consonants),
 * in mushaf order. Empty when the query is too short to say anything.
 */
export function searchGharib(rows: GharibRow[], query: string): GharibRow[] {
  const qs = query
    .split(/\s+/)
    .map(skeleton)
    .filter(Boolean);
  if (!qs.length || qs.some((q) => q.length < 2)) return [];
  return rows.filter((r) => {
    const ws = r[2].split(/\s+/).map(skeleton);
    return qs.every((q) => ws.some((w) => wordMatches(w, q)));
  });
}
