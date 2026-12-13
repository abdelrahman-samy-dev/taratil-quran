/** fawazahmed0/hadith-api on jsDelivr, pinned to one commit (2026-06-03) so the texts and their numbers can't change under the app (`@1` is a branch). The service worker caches it. */
export const HADITH_API = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@df57907be35291c91ad6a6691180e22ca9920784';

/** Arabic edition with diacritics, e.g. ara-bukhari. */
export function editionUrl(slug: string): string {
  return `${HADITH_API}/editions/ara-${slug}.min.json`;
}

/** Where a book's JSON lives: hadith-api, or the app's own /data/ for local books. */
export function bookUrl(info: { slug: string; local?: string }): string {
  return info.local ?? editionUrl(info.slug);
}

/** Same cache name as src/sw.ts uses for hadith-api responses. */
export const HADITH_CACHE = 'taratil-hadith-v1';

export interface RawGrade {
  name: string;
  grade: string;
}

export interface RawHadith {
  hadithnumber: number;
  arabicnumber?: number | string;
  text: string;
  grades?: RawGrade[];
  reference?: { book: number; hadith: number };
}

export interface RawEdition {
  metadata: {
    name: string;
    sections: Record<string, string>;
    section_details?: Record<string, unknown>;
  };
  hadiths: RawHadith[];
}
