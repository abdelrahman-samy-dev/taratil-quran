import { describe, expect, it } from 'vitest';
import raw from '../../public/data/hisn.json';
import { type HisnData, hisnCategory, hisnGroupOf, hisnOrder, searchHisn } from '../../src/features/azkar/hisn-data';
import { hijriParts, occasionsFor, seasonOf } from '../../src/features/home/occasions';

const DAY = 86_400_000;
const hisn = raw as unknown as HisnData;

/** The first day from `from` (scanning ~a Hijri year) where the test holds. */
function find(test: (d: Date) => boolean, from = new Date(2027, 0, 1, 12)): Date {
  for (let i = 0; i < 400; i++) {
    const d = new Date(from.getTime() + i * DAY);
    if (test(d)) return d;
  }
  throw new Error('no such day');
}

const hijri = (m: number, d: number) => (date: Date) => {
  const h = hijriParts(date);
  return !!h && h.m === m && h.d === d;
};
const ids = (date: Date, adjust = 0) => occasionsFor(date, adjust).map((o) => o.id);

describe('occasions', () => {
  it('reads the Umm al-Qura date', () => {
    const h = hijriParts(new Date(2027, 0, 1, 12));
    expect(h?.y).toBe(1448);
    expect(h?.m).toBeGreaterThanOrEqual(1);
    expect(h?.d).toBeGreaterThanOrEqual(1);
  });

  it('marks Ramadan, with the last ten nights and the season decorations', () => {
    const first = find(hijri(9, 1));
    const list = occasionsFor(first);
    expect(list[0].id).toBe('ramadan');
    expect(seasonOf(list)).toBe('ramadan');
    expect(list[0].text).not.toContain('العشر الأواخر');
    const late = occasionsFor(find(hijri(9, 23)));
    expect(late.find((o) => o.id === 'ramadan')?.text).toContain('العشر الأواخر');
  });

  it('counts down to Ramadan from mid-Shaban, and says "tomorrow" on its eve', () => {
    const eve = new Date(find(hijri(9, 1)).getTime() - DAY);
    const soon = occasionsFor(eve).find((o) => o.id === 'ramadan-soon');
    expect(soon?.title).toBe('رمضان غدًا');
    const mid = occasionsFor(find(hijri(8, 20))).find((o) => o.id === 'ramadan-soon');
    expect(mid?.title).toMatch(/^رمضان بعد /);
    expect(ids(find(hijri(8, 10)))).not.toContain('ramadan-soon');
  });

  it('puts the Eids first, with the Eid decorations', () => {
    const fitr = occasionsFor(find(hijri(10, 1)));
    expect(fitr[0].id).toBe('eid-fitr');
    expect(seasonOf(fitr)).toBe('eid');
    expect(ids(find(hijri(10, 4)))).not.toContain('eid-fitr');
    expect(ids(find(hijri(12, 9)))[0]).toBe('arafah');
    expect(seasonOf(occasionsFor(find(hijri(12, 9))))).toBeUndefined();
    for (const d of [10, 13]) expect(ids(find(hijri(12, d)))[0]).toBe('eid-adha');
    expect(ids(find(hijri(12, 14)))).not.toContain('eid-adha');
  });

  it('counts the days to Arafah in the first ten of Dhu al-Hijjah', () => {
    const o = occasionsFor(find(hijri(12, 6))).find((x) => x.id === 'dhulhijjah');
    expect(o?.text).toContain('ويوم عرفة بعد ٣ أيام');
  });

  it('greets a new month, and says when it is a sacred one', () => {
    const rajab = occasionsFor(find(hijri(7, 1))).find((o) => o.id === 'month');
    expect(rajab?.title).toBe('أهلًا بشهر رجب');
    expect(rajab?.text).toContain('الأشهر الحُرُم');
    const safar = occasionsFor(find(hijri(2, 2))).find((o) => o.id === 'month');
    expect(safar?.text).not.toContain('الحُرُم');
    expect(ids(find(hijri(2, 3)))).not.toContain('month');
    expect(ids(find(hijri(1, 1)))).toContain('new-year');
  });

  it('reminds of al-Kahf on Fridays only', () => {
    const friday = find((d) => d.getDay() === 5);
    expect(ids(friday)).toContain('friday');
    expect(ids(new Date(friday.getTime() + DAY))).not.toContain('friday');
  });

  it('shows nothing on an ordinary day, and never more than two', () => {
    const plain = find((d) => {
      const h = hijriParts(d);
      return !!h && h.m === 5 && h.d >= 10 && h.d <= 20 && d.getDay() !== 5;
    });
    expect(occasionsFor(plain)).toEqual([]);
    for (let i = 0; i < 360; i++) expect(occasionsFor(new Date(2027, 0, 1 + i, 12)).length).toBeLessThanOrEqual(2);
  });

  it("follows the user's Hijri adjustment", () => {
    const eve = new Date(find(hijri(9, 1)).getTime() - DAY);
    expect(ids(eve)).not.toContain('ramadan');
    expect(ids(eve, 1)).toContain('ramadan');
  });

  it('links only to chapters that exist', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 360; i++) for (const o of occasionsFor(new Date(2027, 0, 1 + i, 12))) for (const l of o.links) seen.add(l.href);
    const hisnLinks = [...seen].filter((h) => h.startsWith('/azkar/hisn/'));
    expect(hisnLinks.length).toBeGreaterThan(0);
    for (const href of hisnLinks) expect(hisn.chapters[href.split('/').pop()!], href).toBeTruthy();
  });
});

describe('حصن المسلم', () => {
  it('puts every chapter in exactly one group', () => {
    const order = hisnOrder(hisn);
    expect(order.length).toBe(Object.keys(hisn.chapters).length);
    expect(new Set(order).size).toBe(order.length);
    for (const id of Object.keys(hisn.chapters)) expect(hisnGroupOf(hisn, Number(id)), id).toBeTruthy();
  });

  it('turns a chapter into an azkar category with counts', () => {
    for (const id of hisnOrder(hisn)) {
      const c = hisnCategory(hisn, id)!;
      expect(c.id).toBe(`hisn-${id}`);
      expect(c.items.length).toBeGreaterThan(0);
      for (const it of c.items) {
        expect(it.text.trim().length).toBeGreaterThan(0);
        expect(it.count).toBeGreaterThanOrEqual(1);
      }
    }
    expect(hisnCategory(hisn, 9999)).toBeUndefined();
  });

  it('finds chapters by title first, ignoring hamzas and diacritics', () => {
    const hits = searchHisn(hisn, 'السفر');
    expect(hits.length).toBeGreaterThan(1);
    expect(hits[0].byTitle).toBe(true);
    expect(hits[0].title).toContain('السفر');
    const a = searchHisn(hisn, 'الاستغفار').map((h) => h.id);
    expect(searchHisn(hisn, 'الإسْتِغْفار').map((h) => h.id)).toEqual(a);
    expect(searchHisn(hisn, '   ')).toEqual([]);
  });
});
