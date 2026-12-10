import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import chapters from '../../src/data/chapters.json';
import { type RiwayaPageData, riwayaAyahText, riwayaIndexesOfHafs } from '../../src/quran/data';

const page = (r: string, p: number) => JSON.parse(readFileSync(`public/data/riwayat/${r}/${p}.json`, 'utf8')) as RiwayaPageData;
const all = (r: string) => Array.from({ length: 604 }, (_, i) => page(r, i + 1));

describe.each(['warsh', 'qalun'])('%s mushaf', (r) => {
  const pages = all(r);

  it('has the printed 15 lines on every page (8 on the two opening pages)', () => {
    pages.forEach((d, i) => expect(d.l, `page ${i + 1}`).toHaveLength(i < 2 ? 8 : 15));
  });

  it('holds the 6214 ayat of the later Madani count, each ended once by its numbered sign', () => {
    const ends = new Map<string, number>();
    for (const d of pages) {
      expect(d.h).toHaveLength(d.k.length);
      for (const l of d.l) {
        if (l.t !== 'a') continue;
        for (const [w, vi, end] of l.w) {
          if (!end) continue;
          expect(w).toMatch(/^۝[٠-٩]+$/);
          ends.set(d.k[vi], (ends.get(d.k[vi]) ?? 0) + 1);
        }
      }
    }
    expect(ends.size).toBe(6214);
    expect([...ends.values()].every((n) => n === 1)).toBe(true);
  });

  it('maps every ayah to at least one Hafs ayah', () => {
    for (const d of pages) for (const h of d.h) expect(h.length).toBeGreaterThan(0);
  });

  it('starts every surah on the same page as the Hafs mushaf', () => {
    const starts = new Map<number, number>();
    for (const d of pages) for (const l of d.l) if (l.t === 's' && !starts.has(l.s)) starts.set(l.s, d.p);
    for (const c of chapters) expect(starts.get(c.id), `surah ${c.id}`).toBe(c.pages[0]);
  });

  it('prints the Fatiha basmala without a number and maps the ayat to Hafs', () => {
    const d = pages[0];
    expect(d.l[1]).toMatchObject({ t: 'b', s: 1 });
    expect(d.k).toEqual(['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7']);
    expect(d.h[0]).toEqual(['1:2']);
    // «صراط الذين أنعمت عليهم» is an ayah of its own here; both halves are Hafs 1:7.
    expect(d.h[5]).toEqual(['1:7']);
    expect(d.h[6]).toEqual(['1:7']);
  });

  it('counts «الم» with the words after it: Al Imran 1 covers Hafs 1 and 2', () => {
    const d = pages[49];
    expect(d.k[0]).toBe('3:1');
    expect(d.h[0]).toEqual(['3:1', '3:2']);
  });

  it('finds both ayat that make up Ayat al-Kursi', () => {
    const at = riwayaIndexesOfHafs(pages[41], '2:255');
    expect(at).toHaveLength(2);
    expect(at[1]).toBe(at[0] + 1);
  });

  it('gives the whole text of an ayah that runs on to the next page', () => {
    const [before, after] = [pages[84], pages[85]];
    const last = before.k.length - 1;
    expect(before.x[last]).toBeTruthy();
    expect(before.k[last]).toBe(after.k[0]);
    expect(riwayaAyahText(before, last)).toBe(riwayaAyahText(after, 0));
    expect(riwayaAyahText(before, last)).not.toContain('۝');
  });
});
