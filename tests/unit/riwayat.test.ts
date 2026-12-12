import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import chapters from '../../src/data/chapters.json';
import { RIWAYAT, type RiwayaPageData, riwayaAyahText, riwayaEdition, riwayaIndexesOfHafs } from '../../src/quran/data';

const page = (r: string, p: number) => JSON.parse(readFileSync(`public/data/riwayat/${r}/${p}.json`, 'utf8')) as RiwayaPageData;
const all = (r: string) => Array.from({ length: 604 }, (_, i) => page(r, i + 1));

/** What each printed edition is known to do (see the counting notes in scripts/build-riwayat.mjs). */
const EDITIONS = {
  qalun: { count: 6214, basmala: false, alImran1: ['3:1', '3:2'], kursi: 2 },
  warsh: { count: 6214, basmala: false, alImran1: ['3:1', '3:2'], kursi: 2 },
  bazzi: { count: 6220, basmala: true, alImran1: ['3:1', '3:2'], kursi: 2 },
  duri: { count: 6217, basmala: false, alImran1: ['3:1', '3:2'], kursi: 1 },
  susi: { count: 6218, basmala: false, alImran1: ['3:1', '3:2'], kursi: 1 },
  shubah: { count: 6236, basmala: true, alImran1: ['3:1'], kursi: 1 },
};

it('offers Hafs first, then every narration that has pages and a font', () => {
  expect(RIWAYAT.map((r) => r.id)).toEqual(['hafs', ...Object.keys(EDITIONS)]);
  for (const r of Object.keys(EDITIONS)) expect(existsSync(`public/fonts/riwayat/${r}.ttf`), r).toBe(true);
  expect(riwayaEdition('hafs')).toBe('حفص عن عاصم');
  expect(riwayaEdition('bazzi')).toBe('البزي عن ابن كثير، بطبعة مجمع الملك فهد وعدّ الآي المكي');
});

describe.each(Object.entries(EDITIONS))('%s mushaf', (r, e) => {
  const pages = all(r);

  it('has the printed 15 lines on every page (8 on the two opening pages)', () => {
    pages.forEach((d, i) => expect(d.l, `page ${i + 1}`).toHaveLength(i < 2 ? 8 : 15));
  });

  it(`holds the ${e.count} ayat of its count, each ended once by its numbered sign`, () => {
    const ends = new Map<string, number>();
    for (const d of pages) {
      expect(d.h).toHaveLength(d.k.length);
      for (const l of d.l) {
        if (l.t !== 'a') continue;
        for (const [w, vi, end] of l.w) {
          if (!end) continue;
          // al-Duri's older font draws the digits alone as the ornament; the others need ۝.
          expect(w).toMatch(r === 'duri' ? /^[٠-٩]+$/ : /^۝[٠-٩]+$/);
          ends.set(d.k[vi], (ends.get(d.k[vi]) ?? 0) + 1);
        }
      }
    }
    expect(ends.size).toBe(e.count);
    expect([...ends.values()].every((n) => n === 1)).toBe(true);
  });

  it('maps every ayah to at least one Hafs ayah', () => {
    for (const d of pages) for (const h of d.h) expect(h.length).toBeGreaterThan(0);
  });

  it('starts every surah and juz on the same page as the Hafs mushaf', () => {
    const starts = new Map<number, number>();
    for (const d of pages) for (const l of d.l) if (l.t === 's' && !starts.has(l.s)) starts.set(l.s, d.p);
    for (const c of chapters) expect(starts.get(c.id), `surah ${c.id}`).toBe(c.pages[0]);
    expect(pages[20].juz).toBe(1);
    expect(pages[21].juz).toBe(2);
    expect(pages[603].juz).toBe(30);
  });

  it(e.basmala ? 'numbers the Fatiha basmala as ayah 1' : 'prints the Fatiha basmala without a number', () => {
    const d = pages[0];
    expect(d.k).toEqual(['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7']);
    if (e.basmala) {
      expect(d.l[1].t).toBe('a');
      expect(d.h[0]).toEqual(['1:1']);
      expect(d.h[6]).toEqual(['1:7']);
    } else {
      expect(d.l[1]).toMatchObject({ t: 'b', s: 1 });
      expect(d.h[0]).toEqual(['1:2']);
      // «صراط الذين أنعمت عليهم» is an ayah of its own here; both halves are Hafs 1:7.
      expect(d.h[5]).toEqual(['1:7']);
      expect(d.h[6]).toEqual(['1:7']);
    }
  });

  it(`maps Al Imran 1 to Hafs ${e.alImran1.join(' and ')}`, () => {
    const d = pages[49];
    expect(d.k[0]).toBe('3:1');
    expect(d.h[0]).toEqual(e.alImran1);
  });

  it(`finds the ${e.kursi === 2 ? 'two ayat' : 'ayah'} of Ayat al-Kursi`, () => {
    const at = riwayaIndexesOfHafs(pages[41], '2:255');
    expect(at).toHaveLength(e.kursi);
    if (e.kursi === 2) expect(at[1]).toBe(at[0] + 1);
  });

  it('gives the whole text of an ayah that runs on to the next page', () => {
    let seen = 0;
    pages.forEach((d, i) => {
      const last = d.k.length - 1;
      if (!d.x[last] || i === 603) return;
      const next = pages[i + 1];
      expect(next.k[0], `page ${d.p}`).toBe(d.k[last]);
      expect(riwayaAyahText(d, last)).toBe(riwayaAyahText(next, 0));
      expect(riwayaAyahText(d, last)).not.toMatch(/[۝٠-٩]/);
      seen++;
    });
    // In the Kufi count (Shu'bah, as Hafs) every page ends on a complete ayah.
    expect(seen > 0).toBe(e.count !== 6236);
  });
});
