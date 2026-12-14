import { HttpError } from '../../lib/net';
import { normalizeArabic } from '../../lib/arabic';
import { matches, queryTerms } from '../../lib/highlight';
import { HADITH_CACHE, bookUrl, type RawEdition, type RawGrade } from './api';
import { bookBySlug, type BookInfo } from './catalog';
import { prepareRiyad, type RiyadData } from './riyad';

export interface Hadith {
  /** Number in the edition's own numbering (may be fractional, e.g. 402.2). */
  n: number;
  /** Alternative numbering (Sahih Muslim: Abd al-Baqi, e.g. "8.01"). */
  alt?: string;
  text: string;
  grades?: RawGrade[];
  /** Index into Book.sections. */
  sec: number;
}

export interface Section {
  /** Section number in the source (the API's `reference.book`). */
  id: number;
  /** Index of the first hadith in Book.hadiths. */
  start: number;
  /** Index after the last hadith. */
  end: number;
  first: number;
  last: number;
  /** Title from the book itself (رياض الصالحين: the باب). */
  title?: string;
  /** Text shown under the title before the first hadith. */
  intro?: string;
  /** Index into Book.groups. */
  group?: number;
}

/** A group of sections (رياض الصالحين: the كتاب that holds the أبواب). */
export interface SectionGroup {
  title: string;
  intro?: string;
  introTitle?: string;
}

/**
 * A run of numbers the source lists without any text (in every edition of
 * hadith-api, Arabic and English alike). They stay in their place as one row,
 * so the numbering reads without holes.
 */
export interface Gap {
  /** First and last number of the run (the edition's numbering). */
  from: number;
  to: number;
  /** Entries in the run (sub-numbers such as 391.2 count too). */
  count: number;
  /** Index of the hadith the run comes before (hadiths.length after the last one). */
  before: number;
  /** The run starts the next hadith's section, so it shows under that heading. */
  opensSection: boolean;
}

export interface Book {
  info: BookInfo;
  hadiths: Hadith[];
  sections: Section[];
  groups?: SectionGroup[];
  /** Numbers without text, in order (hadith-api books only). */
  gaps?: Gap[];
}

// ── Loading ───────────────────────────────────────────────────────────────

const loaded = new Map<string, Book>();
const pending = new Map<string, Promise<Book>>();

export function cachedBook(slug: string): Book | undefined {
  return loaded.get(slug);
}

/**
 * Downloads (or reads from the service-worker cache) one book with progress
 * reporting (0–1), then prepares it. Only the two most recent books stay in memory.
 */
export function loadBook(slug: string, onProgress?: (p: number) => void): Promise<Book> {
  const hit = loaded.get(slug);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(slug);
  if (inflight) return inflight;
  const info = bookBySlug(slug);
  if (!info) return Promise.reject(new Error(`Unknown book ${slug}`));

  const listeners = new Set<(p: number) => void>();
  if (onProgress) listeners.add(onProgress);
  const run = (async () => {
    const raw = await fetchText(bookUrl(info), info.rawBytes, (p) => listeners.forEach((l) => l(p)));
    // Give the progress bar a frame to show 100% before the (synchronous) parse.
    await nextFrame();
    const book = info.local
      ? prepareRiyad(info, JSON.parse(raw) as RiyadData)
      : prepareBook(info, JSON.parse(raw) as RawEdition);
    loaded.set(slug, book);
    while (loaded.size > 2) loaded.delete(loaded.keys().next().value as string);
    return book;
  })();
  (run as Promise<Book> & { listen?: typeof listeners }).listen = listeners;
  pending.set(slug, run);
  run.finally(() => pending.delete(slug)).catch(() => {});
  return run;
}

/** Subscribe to the progress of a download that is already running. */
export function onBookProgress(slug: string, fn: (p: number) => void): () => void {
  const p = pending.get(slug) as (Promise<Book> & { listen?: Set<(p: number) => void> }) | undefined;
  p?.listen?.add(fn);
  return () => p?.listen?.delete(fn);
}

async function fetchText(url: string, expected: number, onProgress: (p: number) => void): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new HttpError(res.status, url);
      if (!res.body) return await res.text();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const parts: string[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.byteLength;
        parts.push(decoder.decode(value, { stream: true }));
        onProgress(Math.min(0.98, got / expected));
      }
      parts.push(decoder.decode());
      onProgress(1);
      return parts.join('');
    } catch (err) {
      lastErr = err;
      if (err instanceof HttpError && err.status < 500) break;
      await new Promise((r) => setTimeout(r, 700 * 2 ** attempt));
    }
  }
  throw lastErr;
}

function nextFrame(): Promise<void> {
  return new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : r()));
}

/** Is the book's file in the service-worker cache (readable offline)? */
export async function isBookCached(slug: string): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const info = bookBySlug(slug);
    // Books shipped in /data/ are kept by the service worker's data route.
    if (info?.local) return !!(await caches.match(info.local));
    const cache = await caches.open(HADITH_CACHE);
    return !!(await cache.match(bookUrl({ slug })));
  } catch {
    return false;
  }
}

// ── Preparation ───────────────────────────────────────────────────────────

/** Persian yeh/kaf → Arabic (word-final yeh keeps its undotted look as alef maqsura). */
export function arabicLetters(text: string): string {
  return text.replace(/ک/g, 'ك').replace(/ی(?=[ً-ْٰ]*(?:[^؀-ۿ]|$))/g, 'ى').replace(/ی/g, 'ي');
}

export function prepareBook(info: BookInfo, data: RawEdition): Book {
  const hadiths: Hadith[] = [];
  const refs: number[] = [];
  const gaps: Gap[] = [];
  let run: Gap | null = null;
  for (const h of data.hadiths) {
    const text = h.text?.trim();
    if (!text) {
      // A few entries have no text in the source: kept as runs, shown in place.
      if (run) {
        run.to = h.hadithnumber;
        run.count++;
      } else run = { from: h.hadithnumber, to: h.hadithnumber, count: 1, before: hadiths.length, opensSection: false };
      continue;
    }
    if (run) {
      gaps.push(run);
      run = null;
    }
    hadiths.push({
      n: h.hadithnumber,
      alt: info.altNumbering && h.arabicnumber != null ? String(h.arabicnumber) : undefined,
      text: info.persianLetters ? arabicLetters(text) : text,
      grades: h.grades?.length ? h.grades : undefined,
      sec: 0,
    });
    refs.push(h.reference?.book ?? 0);
  }
  if (run) gaps.push(run);
  const sections = buildSections(refs, data.metadata.sections, hadiths);
  placeGaps(gaps, hadiths, sections, data.metadata.section_details);
  return { info, hadiths, sections, gaps };
}

/**
 * Puts each run in a section: the previous hadith's, unless the run is before
 * the first hadith, or the next section starts at or before the run (by the
 * source's own section ranges). The section's number range then covers it,
 * unless the source puts those numbers outside it (Nasa'i 3857–3938 belong to
 * no book there).
 */
export function placeGaps(
  gaps: Gap[],
  hadiths: Hadith[],
  sections: Section[],
  details: Record<string, unknown> | undefined,
): void {
  const range = (s: Section) => {
    const d = details?.[String(s.id)] as { hadithnumber_first?: unknown; hadithnumber_last?: unknown } | undefined;
    const first = d?.hadithnumber_first;
    const last = d?.hadithnumber_last;
    return typeof first === 'number' && typeof last === 'number' ? { first, last } : undefined;
  };
  for (const g of gaps) {
    const next = hadiths[g.before];
    const prev = hadiths[g.before - 1];
    if (next && (!prev || prev.sec !== next.sec)) {
      const r = sections[next.sec] && range(sections[next.sec]);
      g.opensSection = !prev || (!!r && r.first <= g.from);
    }
    const s = sections[(g.opensSection ? next : (prev ?? next))?.sec ?? -1];
    if (!s) continue;
    const r = range(s);
    if (r && (g.from < r.first || g.to > r.last)) continue;
    s.first = Math.min(s.first, g.from);
    s.last = Math.max(s.last, g.to);
  }
}

/** The run that holds number n, if n has no text in the source. */
export function gapOf(gaps: Gap[] | undefined, n: number): Gap | undefined {
  return gaps?.find((g) => g.from <= n && n <= g.to);
}

/**
 * Splits the (number-ordered) hadiths into contiguous sections using each
 * hadith's `reference.book`. The source has noise — stray 0s and the odd
 * hadith tagged with a far-away book — so a section only starts when the
 * following hadiths agree, and never goes backwards. Sets `sec` on each hadith.
 */
export function buildSections(
  refs: number[],
  names: Record<string, string>,
  hadiths: { n: number; sec: number }[],
): Section[] {
  const valid = (b: number) => b in names && (b !== 0 || !!names['0']);
  const sections: Section[] = [];
  let cur = -1;
  const LOOK = 5;
  for (let i = 0; i < refs.length; i++) {
    const b = refs[i];
    let start = false;
    if (cur === -1) {
      // First section: the first valid reference (or 0 for books without one).
      start = true;
      cur = valid(b) ? b : firstValid(refs, i, valid);
    } else if (b > cur && valid(b)) {
      let ok = true;
      for (let k = i + 1, seen = 0; k < refs.length && seen < LOOK; k++) {
        if (!valid(refs[k]) || refs[k] === 0) continue;
        seen++;
        if (refs[k] < b) {
          ok = false;
          break;
        }
      }
      if (ok) {
        cur = b;
        start = true;
      }
    }
    if (start) {
      if (sections.length) closeSection(sections[sections.length - 1], i, hadiths);
      sections.push({ id: cur, start: i, end: i, first: hadiths[i].n, last: hadiths[i].n });
    }
    hadiths[i].sec = sections.length - 1;
  }
  if (sections.length) closeSection(sections[sections.length - 1], refs.length, hadiths);
  return sections;
}

function firstValid(refs: number[], from: number, valid: (b: number) => boolean): number {
  for (let k = from; k < refs.length; k++) if (refs[k] !== 0 && valid(refs[k])) return refs[k];
  return 0;
}

function closeSection(s: Section, end: number, hadiths: { n: number }[]) {
  s.end = end;
  s.last = hadiths[end - 1].n;
}

/** Index of hadith number `n`, or of the nearest following one. -1 if past the end. */
export function indexOfNumber(hadiths: { n: number }[], n: number): number {
  let lo = 0;
  let hi = hadiths.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (hadiths[mid].n >= n) {
      ans = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  return ans;
}

/** Index of the first hadith whose alternative number (e.g. "8.01") starts with n. */
export function indexOfAltNumber(hadiths: { alt?: string }[], n: number): number {
  return hadiths.findIndex((h) => h.alt != null && Math.floor(Number.parseFloat(h.alt)) === n);
}

// ── Search ────────────────────────────────────────────────────────────────

const indexes = new WeakMap<Book, Promise<string[]>>();

/**
 * Normalised copies of every text for diacritic-insensitive search, built in
 * small slices so a big book never blocks the UI.
 */
export function searchIndex(book: Book, onProgress?: (p: number) => void): Promise<string[]> {
  let p = indexes.get(book);
  if (!p) {
    p = buildIndex(
      book.hadiths.map((h) => h.text),
      onProgress,
    );
    indexes.set(book, p);
  }
  return p;
}

export function buildIndex(texts: string[], onProgress?: (p: number) => void): Promise<string[]> {
  const out = new Array<string>(texts.length);
  let i = 0;
  return new Promise((resolve) => {
    const step = (deadline?: { timeRemaining: () => number }) => {
      const t0 = performance.now();
      const budget = () => (deadline ? deadline.timeRemaining() > 2 : performance.now() - t0 < 10);
      do {
        const end = Math.min(texts.length, i + 50);
        for (; i < end; i++) out[i] = normalizeArabic(texts[i]);
      } while (i < texts.length && budget());
      onProgress?.(texts.length ? i / texts.length : 1);
      if (i >= texts.length) resolve(out);
      else schedule(step);
    };
    schedule(step);
  });
}

function schedule(fn: (d?: { timeRemaining: () => number }) => void) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 120 });
  else setTimeout(fn, 0);
}

export function search(index: string[], query: string): number[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const out: number[] = [];
  for (let i = 0; i < index.length; i++) if (matches(index[i], terms)) out.push(i);
  return out;
}

export { highlight, matches, queryTerms } from '../../lib/highlight';
export { cleanText } from './clean';
