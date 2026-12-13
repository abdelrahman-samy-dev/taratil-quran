/**
 * The video library: recitations, lessons, podcasts and khutbas embedded from
 * YouTube, plus a few reference websites. Every channel and video id in
 * data/library.json was checked to exist and allow embedding when it was added.
 * No fatwas or rulings: lessons, talks, tajweed lessons, recitations and
 * khutbas only.
 */
import data from '../../data/library.json';

export type LibCategory = 'recitation' | 'tajweed' | 'podcast' | 'lesson' | 'khutba';

export interface LibPerson {
  key: string;
  name: string;
  honorific?: string;
  channelId: string;
  handle?: string;
  channelTitle: string;
  kind: LibCategory;
  note: string;
}

export interface LibVideo {
  id: string;
  title: string;
  author: string;
  category: LibCategory;
  person: string | null;
  reciterId?: number;
  duration?: string;
}

export interface LibSite {
  name: string;
  url: string;
  note: string;
  kind: string;
}

/**
 * A YouTube title without what the card doesn't need: the English copy of the Arabic
 * title, «HD»/«4K»/«(No Ads)» tags, and empty pieces between the «|» separators.
 * Pieces in Arabic are kept as published.
 */
export function shortTitle(title: string): string {
  const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
  const short = title
    .split('|')
    .map((s) =>
      s
        .replace(/ᴴᴰ|\b(HD|4K)\b|\((No Ads|Official Audio)\)?|\(?\b(Surat?|Surah) [A-Za-z\-' ]*\(?/gi, ' ')
        .replace(/(^|\s)[-–(]*[A-Za-z][A-Za-z0-9'’.\- ()]*[A-Za-z0-9)](?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s\-–_]+|[\s\-–_]+$/g, ''),
    )
    .filter((s) => s && count(s, /[\u0621-\u064A]/g) >= count(s, /[A-Za-z]/g))
    .join(' · ');
  return short || title;
}

export const PEOPLE = data.people as LibPerson[];
export const VIDEOS = (data.videos as LibVideo[]).map((v) => ({ ...v, title: shortTitle(v.title) }));
export const SITES = data.sites as LibSite[];

export const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const channelUrl = (p: LibPerson) => (p.handle ? `https://www.youtube.com/${p.handle}` : `https://www.youtube.com/channel/${p.channelId}`);
export const embedUrl = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
