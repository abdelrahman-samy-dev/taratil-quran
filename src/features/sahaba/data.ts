/**
 * «سير الصحابة»: the Companions part of «صفة الصفوة» by Ibn al-Jawzi, built by
 * scripts/build-sahaba.mjs into public/data/sahaba/ — index.json (credit and the list
 * by class), search.json (every paragraph as plain text) and one file per entry, numbered
 * as in the book. Paragraphs use the seerah's format: a verse is «﴿…﴾⟦surah:from-to⟧».
 * The videos are src/data/sahaba-videos.json, from scripts/build-sahaba-videos.mjs.
 */
import { plural } from '../../lib/arabic';
import { fetchJSON } from '../../lib/net';
import { persisted } from '../../lib/storage';
import videos from '../../data/sahaba-videos.json';

export interface EntryInfo {
  /** The entry's number in the book. */
  n: number;
  /** A short name for lists. */
  name: string;
  /** The book's own heading. */
  h: string;
  /** Words, for the reading time. */
  w: number;
  /** The book does not name this companion. */
  u?: 1;
}

export interface Group {
  t: string;
  /** The author's heading for the class. */
  note: string;
  list: EntryInfo[];
}

export interface SahabaIndex {
  title: string;
  book: string;
  author: string;
  edition: string;
  source: string;
  license: string;
  licenseUrl: string;
  text: string;
  groups: Group[];
}

/** A line of poetry: its two halves (one when the source gives one). */
export type Bayt = [string, string?];

export type Block = string | { h: string } | { v: Bayt[] };

export interface Entry {
  n: number;
  name: string;
  h: string;
  b: Block[];
}

/** For each entry, its paragraphs as plain text: [block index, text]. */
export type SearchData = [n: number, paragraphs: [number, string][]][];

export const loadIndex = () => fetchJSON<SahabaIndex>('/data/sahaba/index.json');
export const loadEntry = (n: number) => fetchJSON<Entry>(`/data/sahaba/${n}.json`);
export const loadSearch = () => fetchJSON<SearchData>('/data/sahaba/search.json');

export const entriesOf = (ix: SahabaIndex) => ix.groups.flatMap((g) => g.list);
export const groupOf = (ix: SahabaIndex, n: number) => ix.groups.find((g) => g.list.some((e) => e.n === n));

/** Minutes to read, at an unhurried pace. */
export const minutes = (words: number) => Math.max(1, Math.round(words / 130));
/** «نحو ٥ دقائق قراءة», with the count's own wording. */
export const readingTime = (words: number) =>
  `نحو ${plural(minutes(words), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')} قراءة`;

/** The entry last opened. */
export const lastRead = persisted<number | null>('sahaba:last', null);

// ── Videos ────────────────────────────────────────────────────────────────

/** [YouTube id, label, YouTube title, duration, entries it is about, lecturer when not the series'] */
export type Episode = [id: string, label: string, title: string, duration: string, entries: number[], by?: string];

export interface Series {
  key: string;
  title: string;
  teacher: string;
  channel: string;
  playlist: string | null;
  note: string;
  episodes: Episode[];
}

export const SERIES = (videos as { series: Series[] }).series;

export const playlistUrl = (s: Series) => (s.playlist ? `https://www.youtube.com/playlist?list=${s.playlist}` : null);

export interface EntryVideo {
  series: Series;
  e: Episode;
}

/** The videos about one entry, series by series. */
export const videosFor = (n: number): EntryVideo[] =>
  SERIES.flatMap((series) => series.episodes.filter((e) => e[4].includes(n)).map((e) => ({ series, e })));

/** Entries with at least one video. */
export const WITH_VIDEOS: ReadonlySet<number> = new Set(SERIES.flatMap((s) => s.episodes.flatMap((e) => e[4])));
