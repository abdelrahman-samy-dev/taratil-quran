/**
 * «رياض الصالحين» ships with the app as public/data/riyad.json (written by
 * scripts/build-riyad.mjs from OpenITI). This turns it into the Book shape the
 * reader uses: one section per باب, grouped by كتاب.
 */
import { arNum } from '../../lib/arabic';
import type { BookInfo } from './catalog';
import type { Book, Hadith, Section, SectionGroup } from './data';

export interface RiyadData {
  source: Record<string, string>;
  kutub: {
    /** «كتاب الأدب» (the first group, before كتاب الأدب, is «المقدمات»). */
    t: string;
    /** Title of the group's intro («مقدمة المؤلف»). */
    it?: string;
    /** Intro text, paragraphs separated by "\n". */
    i?: string;
    abwab: {
      /** The باب's number in the edition. */
      n: number;
      t: string;
      /** al-Nawawi's introduction to the باب (verses and his words). */
      i?: string;
      /** [running number, text]. */
      h: [number, string][];
    }[];
  }[];
}

export function prepareRiyad(info: BookInfo, data: RiyadData): Book {
  const hadiths: Hadith[] = [];
  const sections: Section[] = [];
  const groups: SectionGroup[] = [];
  data.kutub.forEach((k, group) => {
    // The edition writes verse numbers in Western digits («[البينة: 5]»); show Arabic-Indic ones like the rest of the app.
    groups.push({ title: k.t, intro: k.i && arNum(k.i), introTitle: k.it });
    for (const b of k.abwab) {
      const sec = sections.length;
      const start = hadiths.length;
      for (const [n, text] of b.h) hadiths.push({ n, text: arNum(text), sec });
      sections.push({
        id: b.n,
        start,
        end: hadiths.length,
        // A few أبواب only refer back to earlier hadith and have none of their own.
        first: b.h[0]?.[0] ?? 0,
        last: b.h[b.h.length - 1]?.[0] ?? 0,
        title: b.t,
        intro: b.i && arNum(b.i),
        group,
      });
    }
  });
  return { info, hadiths, sections, groups };
}
