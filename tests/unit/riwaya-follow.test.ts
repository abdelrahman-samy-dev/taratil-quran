import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { alignTimings, estimatedTimings } from '../../src/audio/timing';
import { type Recitation, readerFor, recitationRiwaya, recitations, RIWAYA_READERS, setReciter } from '../../src/audio/reciters';
import { type RiwayaIndex, type RiwayaPageData, riwayaPageOf } from '../../src/quran/data';
import { DEFAULT_PREFS, prefs } from '../../src/state/prefs';

const COUNTS = { qalun: 6214, warsh: 6214, bazzi: 6220, duri: 6217, susi: 6218, shubah: 6236 };

describe('the narration of a recording', () => {
  // Names as mp3quran gives them (checked 2026-12-12).
  it.each([
    ['حفص عن عاصم - مرتل', 'hafs'],
    ['حفص عن عاصم - المصحف المعلم', 'hafs'],
    ['ورش عن نافع - مرتل', 'warsh'],
    ['ورش عن نافع من طريق الأزرق - مرتل', 'warsh'],
    ['قالون عن نافع من طريق أبي نشيط - مرتل', 'qalun'],
    ['قالون عن نافع -بالقصر مع السكون- - مرتل', 'qalun'],
    ['البزي عن ابن كثير - مرتل', 'bazzi'],
    ['الدوري عن أبي عمرو -التوسط- - مرتل', 'duri'],
    ['برواية الدوري عن أبي عمرو - بالجمع- - المصحف المجود', 'duri'],
    ['السوسي عن أبي عمرو - مرتل', 'susi'],
    ['شعبة  عن عاصم - مرتل', 'shubah'],
  ])('%s → %s', (style, riwaya) => {
    expect(recitationRiwaya({ style })).toBe(riwaya);
  });

  it.each([
    'ورش عن نافع من طريق أبي بكر الأصبهاني - مرتل',
    'البزي وقنبل عن ابن كثير - مرتل',
    'الدوري عن الكسائي - مرتل',
    'قنبل عن ابن كثير - مرتل',
    'خلف عن حمزة - مرتل',
  ])('%s has no mushaf to follow on', (style) => {
    expect(recitationRiwaya({ style })).toBeNull();
  });
});

describe('the voice for a narration', () => {
  const rec = (id: number, style: string): Recitation =>
    ({ id, reciterId: id, name: `r${id}`, style, server: '', surahs: new Set([1]), timed: true, search: '' });

  beforeEach(() => {
    recitations.value = [
      rec(118, 'حفص عن عاصم - مرتل'),
      rec(112, 'حفص عن عاصم - مرتل'),
      rec(120, 'ورش عن نافع - مرتل'),
      rec(121, 'ورش عن نافع - مرتل'),
      rec(270, 'قالون عن نافع - مرتل'),
      rec(9, 'البزي وقنبل عن ابن كثير - مرتل'),
    ];
    prefs.value = { ...DEFAULT_PREFS };
  });

  it('falls back to the default timed voice', () => {
    expect(readerFor('warsh')).toBe(RIWAYA_READERS.warsh);
    expect(readerFor('hafs')).toBe(prefs.value.reciter);
  });

  it('remembers the voice chosen in each narration', () => {
    setReciter(recitations.value[3]);
    expect(prefs.value.reciter).toBe(121);
    expect(readerFor('warsh')).toBe(121);
    // Hafs keeps its own voice, not the Warsh one now playing.
    expect(readerFor('hafs')).toBe(DEFAULT_PREFS.reciter);
    setReciter(recitations.value[1]);
    expect(readerFor('hafs')).toBe(112);
    expect(readerFor('warsh')).toBe(121);
  });

  it('uses the current voice when it reads that narration and nothing was saved', () => {
    prefs.value = { ...prefs.value, reciter: 270 };
    expect(readerFor('qalun')).toBe(270);
  });

  it('ignores a saved voice that is not in the narration', () => {
    prefs.value = { ...prefs.value, riwayaReaders: { warsh: 118 } };
    expect(readerFor('warsh')).toBe(RIWAYA_READERS.warsh);
  });

  it('does not save a mixed recording for any narration', () => {
    setReciter(recitations.value[5]);
    expect(prefs.value.reciter).toBe(9);
    expect(prefs.value.riwayaReaders).toEqual({});
  });
});

describe('timings in a narration count', () => {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ayah: i + 1, start_time: i * 1000, end_time: i * 1000 + 900 }));

  it('aligns rows numbered in the narration count', () => {
    expect(alignTimings(rows(285), 285)?.starts).toHaveLength(285); // al-Baqarah in Warsh
    expect(alignTimings(rows(285), 286)).toBeNull();
  });

  it('estimates by the given letters per ayah, without the Hafs text', async () => {
    const t = await estimatedTimings(2, 600, [10, 10, 40]);
    expect(t.exact).toBe(false);
    expect(t.starts).toHaveLength(3);
    expect(t.ends[2]).toBeLessThanOrEqual(600);
    const len = (i: number) => t.ends[i] - t.starts[i];
    expect(len(0)).toBeCloseTo(len(1));
    expect(len(2)).toBeGreaterThan(len(0) * 2);
  });
});

describe.each(Object.entries(COUNTS))('%s ayah index', (r, total) => {
  const ix = JSON.parse(readFileSync(`public/data/riwayat/${r}/index.json`, 'utf8')) as RiwayaIndex;

  it(`counts ${total} ayat over the 114 surahs, with a page and a length for each`, () => {
    expect(ix.c).toHaveLength(114);
    expect(ix.c.reduce((a, b) => a + b, 0)).toBe(total);
    ix.c.forEach((n, i) => {
      expect(ix.p[i], `surah ${i + 1}`).toHaveLength(n);
      expect(ix.w[i], `surah ${i + 1}`).toHaveLength(n);
      expect(ix.w[i].every((x) => x > 0)).toBe(true);
    });
  });

  it('gives the page each ayah starts on', () => {
    const seen = new Set<string>();
    for (let p = 1; p <= 604; p++) {
      const d = JSON.parse(readFileSync(`public/data/riwayat/${r}/${p}.json`, 'utf8')) as RiwayaPageData;
      for (const k of d.k) {
        if (seen.has(k)) continue;
        seen.add(k);
        const [s, a] = k.split(':').map(Number);
        expect(riwayaPageOf(ix, s, a), k).toBe(p);
      }
    }
    expect(seen.size).toBe(total);
  });
});
