import chaptersJson from '../data/chapters.json';
import { fetchJSON } from '../lib/net';

export interface Chapter {
  id: number;
  ar: string;
  en: string;
  place: 'makkah' | 'madinah';
  order: number;
  verses: number;
  pages: [number, number];
  bismillah: boolean;
}

export const chapters = chaptersJson as Chapter[];
export const TOTAL_PAGES = 604;

export function chapter(id: number): Chapter {
  return chapters[Math.min(114, Math.max(1, id)) - 1];
}

export const placeLabel = (c: Chapter) => (c.place === 'madinah' ? 'مدنية' : 'مكية');

/** Surah of the first verse on `page` (the first surah whose page range contains it). */
export function chapterAtPage(page: number): Chapter {
  return chapters.find((c) => c.pages[0] <= page && c.pages[1] >= page) ?? chapters[113];
}

/** First page of each juz (1..30). */
export const JUZ_PAGES = [1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];

export function juzAtPage(page: number): number {
  let j = 1;
  for (let i = 0; i < JUZ_PAGES.length; i++) if (JUZ_PAGES[i] <= page) j = i + 1;
  return j;
}

export interface SurahText {
  id: number;
  /** Uthmani text per ayah (index 0 = ayah 1). */
  v: string[];
  /** Mushaf page per ayah. */
  p: number[];
  /** Juz per ayah. */
  j: number[];
}

export const surahText = (id: number) => fetchJSON<SurahText>(`/data/quran/text/${id}.json`);

/** One line of a QCF v2 mushaf page. */
export type MushafLine =
  | { n: number; t: 'a'; w: [glyph: string, verseIndex: number, isEnd: 0 | 1][] }
  | { n: number; t: 's' | 'b'; s: number };

export interface MushafPageData {
  p: number;
  juz: number;
  hizb: number;
  rub: number;
  /** Verse keys on this page, referenced by index from the words. */
  k: string[];
  l: MushafLine[];
}

export const mushafPage = (p: number) => fetchJSON<MushafPageData>(`/data/mushaf/${p}.json`);

/** The other narrations the King Fahd Complex prints, in the order of their readers. */
export type OtherRiwaya = 'qalun' | 'warsh' | 'bazzi' | 'duri' | 'susi' | 'shubah';

/** `count`: the ayah count the Complex's edition of that narration follows. */
export const RIWAYAT: { id: 'hafs' | OtherRiwaya; name: string; short: string; count: string }[] = [
  { id: 'hafs', name: 'حفص عن عاصم', short: 'حفص', count: 'الكوفي' },
  { id: 'qalun', name: 'قالون عن نافع', short: 'قالون', count: 'المدني الأخير' },
  { id: 'warsh', name: 'ورش عن نافع', short: 'ورش', count: 'المدني الأخير' },
  { id: 'bazzi', name: 'البزي عن ابن كثير', short: 'البزي', count: 'المكي' },
  { id: 'duri', name: 'الدوري عن أبي عمرو', short: 'الدوري', count: 'المدني الأول' },
  { id: 'susi', name: 'السوسي عن أبي عمرو', short: 'السوسي', count: 'المدني الأول' },
  { id: 'shubah', name: 'شعبة عن عاصم', short: 'شعبة', count: 'الكوفي' },
];

const riwayaOf = (id: string) => RIWAYAT.find((r) => r.id === id) ?? RIWAYAT[0];
export const riwayaName = (id: string) => riwayaOf(id).name;
export const riwayaShort = (id: string) => riwayaOf(id).short;
/** «حفص عن عاصم» or «ورش عن نافع، بطبعة مجمع الملك فهد وعدّ الآي المدني الأخير». */
export const riwayaEdition = (id: string) => {
  const r = riwayaOf(id);
  return r.id === 'hafs' ? r.name : `${r.name}، بطبعة مجمع الملك فهد وعدّ الآي ${r.count}`;
};

/**
 * A page of another narration's mushaf (scripts/build-riwayat.mjs). Same page numbers,
 * juz and surah starts as the Hafs mushaf; ayah numbers follow that edition's count.
 * Words are Unicode text for the Complex's font of that narration.
 */
export interface RiwayaPageData {
  p: number;
  juz: number;
  /** Absent for al-Bazzi, whose release marks no hizb. */
  hizb?: number;
  /** Ayah keys on this page, in this narration's count. */
  k: string[];
  /** The Hafs keys each ayah covers (for tafsir, bookmarks and links). */
  h: string[][];
  /** Full text of the ayat that run on from or onto another page, by index. */
  x: Record<number, string>;
  l: (
    | { n: number; t: 'a'; w: [text: string, verseIndex: number, isEnd: 0 | 1][] }
    | { n: number; t: 's'; s: number }
    | { n: number; t: 'b'; s: number; x: string }
  )[];
}

export const riwayaPage = (r: OtherRiwaya, p: number) => fetchJSON<RiwayaPageData>(`/data/riwayat/${r}/${p}.json`);

/** The text of one ayah of a narration page, as printed (pause signs included, no number). */
export function riwayaAyahText(d: RiwayaPageData, index: number): string {
  if (d.x[index]) return d.x[index];
  const words: string[] = [];
  for (const l of d.l) if (l.t === 'a') for (const [w, v, end] of l.w) if (v === index && !end) words.push(w);
  return words.join(' ');
}

/** Indexes of the ayat on this page that cover a Hafs key (Ayat al-Kursi is two ayat in the Madani count). */
export const riwayaIndexesOfHafs = (d: RiwayaPageData, hafsKey: string) =>
  d.h.flatMap((h, i) => (h.includes(hafsKey) ? [i] : []));

/**
 * Per-surah facts of a narration's edition (scripts/build-riwayat.mjs), for following a
 * recitation in it: `c` ayah counts, `p` the page each ayah starts on (offset from the
 * surah's first page), `w` each ayah's length in letters.
 */
export interface RiwayaIndex {
  c: number[];
  p: number[][];
  w: number[][];
}

export const riwayaIndex = (r: OtherRiwaya) => fetchJSON<RiwayaIndex>(`/data/riwayat/${r}/index.json`);

/** The page an ayah of this narration starts on (the surah's first page if unknown). */
export function riwayaPageOf(ix: RiwayaIndex, surah: number, ayah: number): number {
  const first = chapter(surah).pages[0];
  return first + (ix.p[surah - 1]?.[ayah - 1] ?? 0);
}

/** Parse "2:255" */
export function parseKey(key: string): [surah: number, ayah: number] {
  const [s, a] = key.split(':').map(Number);
  return [s, a];
}

export const BASMALA = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ';
