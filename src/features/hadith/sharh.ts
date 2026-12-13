/**
 * «شرح الحديث» from موسوعة الأحاديث النبوية (HadeethEnc.com), built by
 * scripts/build-sharh.mjs into public/data/sharh/:
 *   index.json          the edition (version, date) and the bucket count
 *   links/<book>.json   hadith number → HadeethEnc id
 *   <bucket>.json       HadeethEnc id → the entry, as published (bucket = id % buckets)
 * Its terms allow republishing unchanged, with the publisher, the source and the version
 * named; the sheet shows every field as it is, with that credit.
 */
import { signal } from '@preact/signals';
import { fetchJSON, HttpError } from '../../lib/net';

export interface Sharh {
  /** Title. */
  t: string;
  /** The hadith as HadeethEnc quotes it. */
  h: string;
  /** Explanation. */
  e: string;
  /** Word meanings, one per line. */
  w: string;
  /** Benefits, one per line. */
  b: string;
  /** Grade. */
  g: string;
  /** Takhrij. */
  k: string;
  /** The hadith's page on HadeethEnc.com. */
  u: string;
}

export interface SharhIndex {
  source: string;
  site: string;
  version: string;
  updated: string;
  count: number;
  buckets: number;
}

export const sharhIndex = () => fetchJSON<SharhIndex>('/data/sharh/index.json');

/** Loaded links per book slug: number → HadeethEnc id (empty when the book has none). */
export const sharhLinks = signal<Record<string, Record<string, number>>>({});
const asked = new Set<string>();

/** Loads a book's links once; cards read them from `sharhLinks`. */
export function ensureSharhLinks(book: string): void {
  if (asked.has(book)) return;
  asked.add(book);
  fetchJSON<Record<string, number>>(`/data/sharh/links/${book}.json`)
    .catch((e: unknown) => {
      if (e instanceof HttpError && e.status === 404) return {}; // no explained hadith in this book
      asked.delete(book); // try again next time
      throw e;
    })
    .then((map) => (sharhLinks.value = { ...sharhLinks.value, [book]: map }))
    .catch(() => {});
}

export async function loadSharh(id: number): Promise<{ entry: Sharh; index: SharhIndex }> {
  const index = await sharhIndex();
  const bucket = await fetchJSON<Record<string, Sharh>>(`/data/sharh/${id % index.buckets}.json`);
  const entry = bucket[id];
  if (!entry) throw new Error(`No sharh ${id}`);
  return { entry, index };
}

/** The hadith whose explanation is open (one sheet for the whole hadith section). */
export const openSharh = signal<{ id: number; label: string } | null>(null);

/** Lines of a list field, without the source's empty placeholders («...»). */
export function lines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^\.+$/.test(l));
}
