import { computed } from '@preact/signals';
import meta from '../data/quran-meta.json';
import diff1405 from '../data/mushaf-1405.json';
import { fetchJSON } from '../lib/net';
import { prefs, type MushafEdition } from '../state/prefs';
import { chapter, chapters, type Chapter, type MushafPageData } from './data';

/**
 * Where things are in the mushaf, in the print being read. The Hafs mushaf comes in the
 * King Fahd Complex's 1421 print (the default) or its 1405 print: same 604 pages and the
 * same surah and juz starts, but 25 pages begin at another ayah (scripts/build-mushaf-1405.mjs).
 * The other narrations follow the 1421 pages.
 */
export const edition = computed<MushafEdition>(() =>
  prefs.value.mushafRiwaya === 'hafs' && prefs.value.mushafEdition === '1405' ? '1405' : '1421',
);

export const EDITIONS: { id: MushafEdition; label: string }[] = [
  { id: '1421', label: 'طبعة ١٤٢١هـ' },
  { id: '1405', label: 'طبعة ١٤٠٥هـ' },
];

export const EDITION_HINT =
  'كلتاهما من طبعات مجمع الملك فهد بالمدينة النبوية، وتختلف بينهما مواضع بعض الصفحات. ألوان التجويد في طبعة ١٤٢١هـ.';

/** Where the 1405 print differs from the 1421 one (built by scripts/build-mushaf-1405.mjs). */
const OLD = diff1405 as unknown as {
  pageStart: Record<string, string>;
  surahPages: Record<string, [number, number]>;
  quarters: Record<string, number>;
};

const keyOf = (k: string) => k.split(':').map(Number) as [number, number];

const STARTS: Record<MushafEdition, [number, number][]> = {
  '1421': (meta.pageStart as string[]).map(keyOf),
  '1405': (meta.pageStart as string[]).map((k, i) => keyOf(OLD.pageStart[i + 1] ?? k)),
};

/** The first ayah of each page, as [surah, ayah] (index 0 = page 1). */
export const pageStarts = (ed: MushafEdition = edition.value) => STARTS[ed];

/** Mushaf page (1–604) of an ayah, without loading anything. */
export function pageOf(surah: number, ayah: number, ed: MushafEdition = edition.value): number {
  const starts = STARTS[ed];
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const [s, a] = starts[mid];
    if (s < surah || (s === surah && a <= ayah)) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** The surah of the first ayah on a page. */
export function chapterAtPage(page: number, ed: MushafEdition = edition.value): Chapter {
  return chapter(STARTS[ed][Math.min(604, Math.max(1, page)) - 1][0]);
}

/** First and last page of a surah. */
export function surahPages(id: number, ed: MushafEdition = edition.value): [number, number] {
  const own = ed === '1405' ? OLD.surahPages[id] : undefined;
  return own ?? chapter(id).pages;
}

/** The surahs with at least one ayah on the pages from…to. */
export const surahsOnPages = (from: number, to: number, ed: MushafEdition = edition.value) =>
  chapters.filter((c) => {
    const [a, b] = surahPages(c.id, ed);
    return b >= from && a <= to;
  });

export interface Quarter {
  rub: number;
  hizb: number;
  page: number;
  key: string;
}

const QUARTERS: Record<MushafEdition, Quarter[]> = {
  '1421': meta.quarters,
  '1405': meta.quarters.map((q) => ({ ...q, page: OLD.quarters[q.rub] ?? q.page })),
};

/** The hizb quarter that has begun by the top of a page. */
export const quarterAtPage = (page: number, ed: MushafEdition = edition.value) =>
  QUARTERS[ed].filter((q) => q.page <= page).pop();

/** One page of the Hafs mushaf in a print: its lines of glyphs for that print's page font. */
export const mushafPage = (p: number, ed: MushafEdition = edition.value) =>
  fetchJSON<MushafPageData>(ed === '1405' ? `/data/mushaf-1405/${p}.json` : `/data/mushaf/${p}.json`);

/** The page of a Hafs ayah key ("2:255") in the print being read; `fallback` for anything else. */
export function pageOfKey(key: string | undefined, fallback: number, ed: MushafEdition = edition.value): number {
  const [s, a] = (key ?? '').split(':').map(Number);
  return s >= 1 && s <= 114 && a >= 1 && a <= chapter(s).verses ? pageOf(s, a, ed) : fallback;
}
