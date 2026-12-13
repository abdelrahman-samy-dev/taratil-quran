import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import diff from '../../src/data/mushaf-1405.json';
import { chapters, type MushafPageData } from '../../src/quran/data';
import {
  chapterAtPage,
  edition,
  pageOf,
  pageOfKey,
  quarterAtPage,
  surahPages,
  surahsOnPages,
} from '../../src/quran/layout';
import { DEFAULT_PREFS, prefs } from '../../src/state/prefs';

const read = <T>(rel: string) => JSON.parse(readFileSync(join(process.cwd(), rel), 'utf8')) as T;
const pagesOf = (dir: string) => Array.from({ length: 604 }, (_, i) => read<MushafPageData>(`public/data/${dir}/${i + 1}.json`));
const PRINTS = { '1421': pagesOf('mushaf'), '1405': pagesOf('mushaf-1405') } as const;
const ALL_KEYS = chapters.flatMap((c) => Array.from({ length: c.verses }, (_, i) => `${c.id}:${i + 1}`));

describe('the two prints', () => {
  it.each(['1421', '1405'] as const)('%s: every ayah once and in order, on whole pages of glyphs', (ed) => {
    const pages = PRINTS[ed];
    expect(pages.flatMap((p) => p.k)).toEqual(ALL_KEYS);
    for (const pg of pages) {
      if (pg.p > 2) expect(pg.l, `page ${pg.p}`).toHaveLength(15);
      for (const l of pg.l) if (l.t === 'a') for (const [glyph] of l.w) expect(glyph.length).toBeGreaterThan(0);
    }
  });

  it('use their own page fonts', () => {
    // v1 numbers the glyphs of each page from U+FB51, v2 from U+FC41.
    const first = (ed: '1421' | '1405') => {
      const line = PRINTS[ed][0].l.find((l) => l.t === 'a');
      return line?.t === 'a' ? line.w[0][0] : '';
    };
    expect(first('1405').codePointAt(0)).toBe(0xfb51);
    expect(first('1421').codePointAt(0)).toBe(0xfc41);
  });

  it('page every ayah where its print puts it', () => {
    for (const ed of ['1421', '1405'] as const) {
      for (const pg of PRINTS[ed]) for (const k of pg.k) expect(pageOfKey(k, 0, ed), `${ed} ${k}`).toBe(pg.p);
    }
  });

  it('agree with the surah files and the surah ranges of the 1421 print', () => {
    for (const c of chapters) {
      const text = read<{ p: number[] }>(`public/data/quran/text/${c.id}.json`);
      text.p.forEach((p, i) => expect(pageOf(c.id, i + 1, '1421')).toBe(p));
      const on = PRINTS['1421'].filter((pg) => pg.k.some((k) => k.startsWith(`${c.id}:`))).map((pg) => pg.p);
      expect(c.pages, `surah ${c.id}`).toEqual([on[0], on[on.length - 1]]);
    }
  });

  it('start the juz on the same pages (the app keeps one juz table)', () => {
    expect(diff.juz).toEqual({});
  });
});

describe('finding places in the print being read', () => {
  afterEach(() => {
    prefs.value = { ...DEFAULT_PREFS };
  });

  it('follows the choice in the settings, for Hafs only', () => {
    expect(edition.value).toBe('1421');
    prefs.value = { ...DEFAULT_PREFS, mushafEdition: '1405' };
    expect(edition.value).toBe('1405');
    expect(pageOf(5, 77)).toBe(121);
    prefs.value = { ...DEFAULT_PREFS, mushafEdition: '1405', mushafRiwaya: 'warsh' };
    expect(edition.value).toBe('1421');
    prefs.value = { ...DEFAULT_PREFS, mushafEdition: 'x' as never };
    expect(edition.value).toBe('1421');
  });

  it('pages an ayah that the prints put on different pages', () => {
    expect(pageOf(5, 77, '1421')).toBe(120);
    expect(pageOf(5, 77, '1405')).toBe(121);
    expect(pageOf(81, 1, '1421')).toBe(586);
    expect(pageOf(80, 41, '1421')).toBe(586);
    expect(pageOf(80, 41, '1405')).toBe(585);
  });

  it('names the surah at the top of a page and the surahs on a range of pages', () => {
    expect(chapterAtPage(586, '1421').id).toBe(80);
    expect(chapterAtPage(586, '1405').id).toBe(81);
    expect(surahPages(80, '1421')).toEqual([585, 586]);
    expect(surahPages(80, '1405')).toEqual([585, 585]);
    expect(surahsOnPages(586, 586, '1421').map((c) => c.id)).toEqual([80, 81]);
    expect(surahsOnPages(586, 586, '1405').map((c) => c.id)).toEqual([81]);
  });

  it('finds the hizb quarter of a page', () => {
    expect(quarterAtPage(599, '1421')?.rub).toBe(239);
    expect(quarterAtPage(599, '1405')?.rub).toBe(240);
    expect(quarterAtPage(1, '1405')?.rub).toBe(1);
  });

  it('keeps the saved page of a bookmark when its key is not an ayah', () => {
    expect(pageOfKey('2:255', 9, '1421')).toBe(42);
    expect(pageOfKey(undefined, 9)).toBe(9);
    expect(pageOfKey('2:300', 9)).toBe(9);
    expect(pageOfKey('nope', 9)).toBe(9);
  });
});
