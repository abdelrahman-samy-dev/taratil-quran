/**
 * Curated shelves on the listening screen. Ids are mp3quran reciter ids; the
 * recordings themselves still come from the live reciter list, so a shelf only
 * shows reciters that are actually available.
 */
export interface FeaturedReciter {
  reciterId: number;
  /** Display name for places that render before the reciter list loads (the timeline). */
  name?: string;
  /** One well-documented fact, shown on the timeline. */
  note?: string;
  /** Life span, for the reciters of the Egyptian school who have passed away. */
  years?: [number, number];
  /** Cover palette (see ui/art/Cover.tsx); chosen so neighbours differ. */
  tone: number;
}

export interface Shelf {
  id: string;
  title: string;
  note: string;
  reciters: FeaturedReciter[];
}

export const SHELVES: Shelf[] = [
  {
    id: 'egypt',
    title: 'دولة التلاوة المصرية',
    note: 'سبعة أصوات على خط واحد، بترتيب الميلاد',
    reciters: [
      { reciterId: 241, name: 'محمد رفعت', note: 'افتتح بث الإذاعة المصرية بتلاوته', years: [1882, 1950], tone: 2 },
      { reciterId: 125, name: 'مصطفى إسماعيل', years: [1905, 1978], tone: 1 },
      { reciterId: 118, name: 'محمود خليل الحصري', note: 'أول من سجّل المصحف المرتل كاملًا', years: [1917, 1980], tone: 0 },
      { reciterId: 112, name: 'محمد صديق المنشاوي', years: [1920, 1969], tone: 4 },
      { reciterId: 121, name: 'محمود علي البنا', years: [1926, 1985], tone: 5 },
      { reciterId: 51, name: 'عبد الباسط عبد الصمد', note: 'أول نقيب لقراء مصر', years: [1927, 1988], tone: 6 },
      { reciterId: 106, name: 'محمد محمود الطبلاوي', years: [1934, 2020], tone: 7 },
    ],
  },
  {
    id: 'voices',
    title: 'أصوات معاصرة',
    note: 'من أكثر التلاوات استماعًا',
    reciters: [
      { reciterId: 54, tone: 0 },
      { reciterId: 31, tone: 8 },
      { reciterId: 102, tone: 2 },
      { reciterId: 92, tone: 1 },
      { reciterId: 123, tone: 5 },
      { reciterId: 30, tone: 3 },
      { reciterId: 5, tone: 9 },
      { reciterId: 86, tone: 6 },
      { reciterId: 109, tone: 4 },
      { reciterId: 74, tone: 7 },
      { reciterId: 12, tone: 2 },
      { reciterId: 9, tone: 1 },
      { reciterId: 111, tone: 8 },
    ],
  },
];

const TONES = new Map<number, number>();
for (const s of SHELVES) for (const r of s.reciters) TONES.set(r.reciterId, r.tone);

/** A stable cover palette for any reciter, featured or not. */
export function toneFor(reciterId: number): number {
  return TONES.get(reciterId) ?? (reciterId * 7) % 10;
}

export function yearsFor(reciterId: number): [number, number] | undefined {
  for (const s of SHELVES) for (const r of s.reciters) if (r.reciterId === reciterId) return r.years;
  return undefined;
}

