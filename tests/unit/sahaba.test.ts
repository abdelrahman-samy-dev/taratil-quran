import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLUED, NAMES, UNNAMED, WASL, sameWord } from '../../scripts/build-sahaba.mjs';
import { SERIES, WITH_VIDEOS, entriesOf, videosFor, type Entry, type SahabaIndex, type SearchData } from '../../src/features/sahaba/data';
import { plainText, segments } from '../../src/features/seerah/data';

const DIR = join(process.cwd(), 'public', 'data', 'sahaba'); // vitest runs from the project root
const read = <T>(path: string) => JSON.parse(readFileSync(join(DIR, path), 'utf8')) as T;
const ix = read<SahabaIndex>('index.json');
const list = entriesOf(ix);
const entries = list.map((e) => read<Entry>(`${e.n}.json`));
const paragraphs = entries.flatMap((e) => e.b.filter((x): x is string => typeof x === 'string'));
const poems = entries.flatMap((e) => e.b.flatMap((x) => (typeof x === 'object' && 'v' in x ? [x.v] : [])));

/** The mushaf's text of an ayah range, without diacritics or pause marks, as the check compares it. */
const AYAT = JSON.parse(readFileSync(join(process.cwd(), 'public/data/quran/search.json'), 'utf8')) as [number, number, string][];
const bare = (s: string) => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '').replace(/\s+/g, ' ').trim();
const range = (s: number, a: number, b: number) =>
  bare(
    AYAT.filter(([x, y]) => x === s && y >= a && y <= b)
      .map((r) => r[2])
      .join(' '),
  );

describe('sahaba data', () => {
  it("has the book's 156 entries in its order, 150 of them named, in seven classes", () => {
    expect(list.map((e) => e.n)).toEqual(Array.from({ length: 156 }, (_, i) => i + 2));
    expect(list.filter((e) => !e.u).map((e) => e.n)).toHaveLength(150);
    expect(list.filter((e) => e.u).map((e) => e.n)).toEqual(UNNAMED);
    expect(ix.groups.map((g) => g.t)).toEqual([
      'العشرة',
      'الطبقة الأولى',
      'الطبقة الثانية',
      'الطبقة الثالثة',
      'الطبقة الرابعة',
      'الطبقة الخامسة',
      'الصحابيات',
    ]);
    expect(ix.groups.at(-1)!.list).toHaveLength(33);
  });

  it('gives every entry its short name, its heading from the book and its text', () => {
    for (const [k, e] of entries.entries()) {
      expect(e.n).toBe(list[k].n);
      expect(e.name).toBe(NAMES[e.n]);
      expect(list[k].name).toBe(e.name);
      expect(e.h.length).toBeGreaterThan(3);
      expect(e.b.some((x) => typeof x === 'string' && x.length > 20), e.name).toBe(true);
    }
    expect(entries[0]).toMatchObject({ name: 'أبو بكر الصديق', h: 'أبو بكر الصديق رضي الله عنه' });
    expect(entries[0].b[0]).toEqual({ h: 'ذكر اسمه ونسبه' });
    expect(entries.find((e) => e.n === 109)!.h).toMatch(/^حكيم بن حزام/);
  });

  it('names the book, the edition and the licence, and pins the source file', () => {
    expect(ix.book).toBe('صفة الصفوة');
    expect(ix.edition).toMatch(/تحقيق/);
    expect(ix.license).toBe('CC BY-NC-SA 4.0');
    expect(ix.source).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/OpenITI\/0600AH\/[0-9a-f]{40}\/data\/0597IbnJawzi\/0597IbnJawzi\.SifatSafwa\/0597IbnJawzi\.SifatSafwa\.JK000067-ara2$/,
    );
  });

  it('keeps no markup from the source file and none of the fixed slips', () => {
    const glued = new Set(Object.keys(GLUED));
    const wasl = new Set(Object.keys(WASL));
    for (const p of [...paragraphs, ...poems.flat(2).filter((x): x is string => !!x)]) {
      expect(p).not.toMatch(/PageV\d|ms\d|@Q[BE]@|[{}#~%|]/);
      for (const w of plainText(p).split(' ')) {
        expect(glued.has(w), w).toBe(false);
        expect(wasl.has(w), w).toBe(false);
      }
    }
    const all = JSON.stringify(entries);
    expect(all).not.toContain('حليم بن حزام');
    expect(all).not.toContain('يكتبون ما أنزلنا');
    expect(all).not.toContain('وإذ قد انتهينا');
  });

  it('writes poetry as lines of one or two halves', () => {
    expect(poems.length).toBeGreaterThan(20);
    for (const lines of poems) {
      for (const l of lines) {
        expect(l.length === 1 || l.length === 2).toBe(true);
        for (const half of l) expect(half && half.trim()).toBeTruthy();
      }
    }
  });

  it('writes every quotation of the Quran in the mushaf words of the ayat it names', () => {
    let verses = 0;
    for (const p of paragraphs) {
      for (const s of segments(p)) {
        if (s.k !== 'verse') continue;
        verses++;
        expect(s.ref, s.t).toBeDefined(); // `build-sahaba.mjs --check` lists any the mushaf does not have
        const r = s.ref!;
        expect(r.b).toBeGreaterThanOrEqual(r.a);
        expect(range(r.s, r.a, r.b), `${r.s}:${r.a}-${r.b}`).toContain(bare(s.t.replace(/\s?۝\d+/g, '')));
      }
    }
    expect(verses).toBeGreaterThan(70);
  });

  it('has every paragraph and poem in the search file, as plain text', () => {
    const search = read<SearchData>('search.json');
    expect(search.map(([n]) => n)).toEqual(list.map((e) => e.n));
    for (const [k, [, ps]] of search.entries()) {
      const e = entries[k];
      const expected = e.b.flatMap((b, i): [number, string][] =>
        typeof b === 'string' ? [[i, plainText(b)]] : 'v' in b ? [[i, b.v.map((l) => l.join(' ')).join(' ')]] : [],
      );
      expect(ps).toEqual(expected);
    }
  });
});

describe('sahaba videos', () => {
  const episodes = SERIES.flatMap((s) => s.episodes);

  it('lists YouTube ids once each, with a label and a duration', () => {
    expect(episodes.length).toBeGreaterThan(100);
    expect(new Set(episodes.map((e) => e[0])).size).toBe(episodes.length);
    for (const [id, label, title, duration] of episodes) {
      expect(id).toMatch(/^[\w-]{11}$/);
      expect(label.trim()).toBeTruthy();
      expect(title.trim()).toBeTruthy();
      expect(duration).toMatch(/^\d{1,2}(:\d\d){1,2}$/);
    }
  });

  it('links episodes only to entries of the book, and finds them by entry', () => {
    const known = new Set(list.map((e) => e.n));
    for (const e of episodes) for (const n of e[4]) expect(known.has(n), `${e[1]} → ${n}`).toBe(true);
    expect(WITH_VIDEOS.size).toBeGreaterThan(70);
    expect(videosFor(2).map((v) => v.series.key)).toContain('radio-weekly');
    expect(videosFor(124)).toEqual([]);
  });

  it('names each series, its presenter and its channel', () => {
    for (const s of SERIES) {
      expect(s.title && s.teacher && s.channel && s.note).toBeTruthy();
      if (s.playlist) expect(s.playlist).toMatch(/^PL[\w-]+$/);
      expect(JSON.stringify(s)).not.toMatch(/مصطفى حسني/);
    }
  });
});

describe('telling a quotation from the author', () => {
  it('compares words letter for letter, reading the dagger alif either way', () => {
    expect(sameWord('الرحمن', 'الرَّحْمَٰنِ')).toBe(true);
    expect(sameWord('السموات', 'السَّمَاوَاتِ')).toBe(false);
    expect(sameWord('ستجداني', 'سَتَجِدُنِي')).toBe(false);
    expect(sameWord('قال', 'قُلْ')).toBe(false);
  });
});
