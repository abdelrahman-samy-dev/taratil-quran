/**
 * «حصن المسلم» (Hisn al-Muslim) — built by scripts/build-hisn.mjs into
 * public/data/hisn.json and fetched on demand (the service worker keeps it
 * for offline use). Each chapter becomes an azkar category `hisn-<id>`, so
 * counting, progress and the daily log work exactly as in the other azkar.
 */
import { normalizeArabic } from '../../lib/arabic';
import { fetchJSON } from '../../lib/net';
import type { AzkarCategory } from './azkar-data';

export interface HisnGroup {
  id: string;
  title: string;
  /** Chapter ids, in reading order. */
  chapters: number[];
}

export interface HisnChapter {
  title: string;
  /** t = text, n = repetitions, s = the book's takhrij when known. */
  items: { t: string; n: number; s?: string }[];
}

export interface HisnData {
  source: { book: string; author: string; url: string; takhrij?: { name: string; url: string; license: string } };
  groups: HisnGroup[];
  chapters: Record<string, HisnChapter>;
}

let pending: Promise<HisnData> | null = null;

export function loadHisn(): Promise<HisnData> {
  pending ??= fetchJSON<HisnData>('/data/hisn.json').catch((e: unknown) => {
    pending = null; // let the next visit retry (e.g. it was offline)
    throw e;
  });
  return pending;
}

export const hisnCategoryId = (id: number) => `hisn-${id}`;

/** All chapter ids in the app's reading order (group by group). */
export function hisnOrder(d: HisnData): number[] {
  return d.groups.flatMap((g) => g.chapters);
}

export function hisnGroupOf(d: HisnData, id: number): HisnGroup | undefined {
  return d.groups.find((g) => g.chapters.includes(id));
}

/** A chapter in the shape the azkar screen renders. */
export function hisnCategory(d: HisnData, id: number): AzkarCategory | undefined {
  const c = d.chapters[String(id)];
  if (!c) return undefined;
  return { id: hisnCategoryId(id), title: c.title, short: c.title, items: c.items.map((i) => ({ text: i.t, count: i.n, src: i.s })) };
}

export interface HisnHit {
  id: number;
  title: string;
  /** The chapter matched by its title (ranked first), not only by a text inside it. */
  byTitle: boolean;
}

const searchIndex = new WeakMap<HisnData, { id: number; title: string; key: string; all: string }[]>();

function indexOf(d: HisnData) {
  let idx = searchIndex.get(d);
  if (!idx) {
    idx = hisnOrder(d).map((id) => {
      const c = d.chapters[String(id)];
      const key = normalizeArabic(c.title);
      return { id, title: c.title, key, all: `${key} ${normalizeArabic(c.items.map((i) => i.t).join(' '))}` };
    });
    searchIndex.set(d, idx);
  }
  return idx;
}

/** Chapters whose title or texts contain every word of the query (letters only, no vowels). */
export function searchHisn(d: HisnData, query: string): HisnHit[] {
  const words = normalizeArabic(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: HisnHit[] = [];
  for (const c of indexOf(d)) {
    if (words.every((w) => c.all.includes(w))) hits.push({ id: c.id, title: c.title, byTitle: words.every((w) => c.key.includes(w)) });
  }
  return hits.sort((a, b) => Number(b.byTitle) - Number(a.byTitle));
}
