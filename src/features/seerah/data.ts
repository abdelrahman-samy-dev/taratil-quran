/**
 * «السيرة وقصص الأنبياء»: two books by Ibn Kathir, built by scripts/build-seerah.mjs
 * into public/data/seerah/<book>/ — index.json (credit and chapter list) and one file
 * per chapter. A paragraph is plain text where a verse is written
 * «﴿…﴾⟦surah:from-to⟧», the verse in the mushaf's words with «۝N» after each ayah.
 */
import { plural } from '../../lib/arabic';
import { fetchJSON } from '../../lib/net';
import { persisted } from '../../lib/storage';

export type BookId = 'qisas' | 'fusul';

export const BOOKS: { id: BookId; tab: string; title: string; blurb: string }[] = [
  { id: 'qisas', tab: 'قصص الأنبياء', title: 'قصص الأنبياء', blurb: 'من آدم إلى عيسى عليهم السلام' },
  { id: 'fusul', tab: 'السيرة النبوية', title: 'الفصول في سيرة الرسول ﷺ', blurb: 'السيرة والمغازي والشمائل في فصول قصيرة' },
];

export const isBook = (id: string | undefined): id is BookId => BOOKS.some((b) => b.id === id);

export interface ChapterInfo {
  n: number;
  t: string;
  /** Words, for the reading time. */
  w: number;
}

export interface BookIndex {
  id: BookId;
  title: string;
  author: string;
  edition: string;
  note: string;
  source: string;
  license: string;
  licenseUrl: string;
  text: string;
  parts: { t: string; ch: ChapterInfo[] }[];
}

export type Block = string | { h: string };

export interface Chapter {
  t: string;
  b: Block[];
}

export const loadIndex = (id: BookId) => fetchJSON<BookIndex>(`/data/seerah/${id}/index.json`);
export const loadChapter = (id: BookId, n: number) => fetchJSON<Chapter>(`/data/seerah/${id}/${n}.json`);

export const chaptersOf = (ix: BookIndex) => ix.parts.flatMap((p) => p.ch);

/** Minutes to read, at an unhurried pace. */
export const minutes = (words: number) => Math.max(1, Math.round(words / 130));
/** «نحو ٥ دقائق قراءة», with the count's own wording. */
export const readingTime = (words: number) =>
  `نحو ${plural(minutes(words), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')} قراءة`;

/** The chapter last opened in each book. */
export const lastRead = persisted<Partial<Record<BookId, number>>>('seerah:last', {});

// ── Paragraphs ─────────────────────────────────────────────────────────────

export interface VerseRef {
  s: number;
  a: number;
  b: number;
}

export type Segment = { k: 'text'; t: string } | { k: 'verse'; t: string; ref?: VerseRef };

const VERSE = /﴿([^﴾]*)﴾(?:⟦(\d+):(\d+)(?:-(\d+))?⟧)?/g;

/** A paragraph as text and verses. */
export function segments(p: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of p.matchAll(VERSE)) {
    if (m.index > last) out.push({ k: 'text', t: p.slice(last, m.index) });
    const ref = m[2] ? { s: Number(m[2]), a: Number(m[3]), b: Number(m[4] ?? m[3]) } : undefined;
    out.push({ k: 'verse', t: m[1], ref });
    last = m.index + m[0].length;
  }
  if (last < p.length) out.push({ k: 'text', t: p.slice(last) });
  return out;
}

/** The paragraph as it reads, without the verse places and ayah numbers (for search). */
export const plainText = (p: string) =>
  p
    .replace(/⟦[^⟧]*⟧/g, '')
    .replace(/\s?۝\d+/g, '')
    .replace(/[﴿﴾]/g, '');

/** Verse text with every «۝N» as the end-of-ayah sign and its number in Arabic digits. */
export const ayahMarks = (t: string, digits: (n: number) => string) => t.replace(/۝(\d+)/g, (_, n) => `۝${digits(Number(n))}`);
