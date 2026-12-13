import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chapters, type MushafPageData } from '../../src/quran/data';
import {
  ayahEntries,
  entriesOn,
  entryWords,
  type GharibEntry,
  type GharibIndex,
  type GharibRow,
  gharibWords,
  searchGharib,
  tappedWords,
  textWordsOf,
  withoutPauses,
  wordPlaces,
} from '../../src/quran/gharib';

const read = <T>(rel: string) => JSON.parse(readFileSync(join(process.cwd(), rel), 'utf8')) as T;
const ix = read<GharibIndex>('public/data/gharib/index.json');
const lists = chapters.map((c) => read<GharibEntry[]>(`public/data/gharib/${c.id}.json`));
const rows = read<GharibRow[]>('public/data/gharib/search.json');
const texts = chapters.map((c) => read<{ v: string[] }>(`public/data/quran/text/${c.id}.json`).v);
const verse = (s: number, a: number) => texts[s - 1][a - 1];
const pagesOf = (dir: string) => Array.from({ length: 604 }, (_, i) => read<MushafPageData>(`public/data/${dir}/${i + 1}.json`));
const PRINTS = { '1421': pagesOf('mushaf'), '1405': pagesOf('mushaf-1405') } as const;

describe('the meanings', () => {
  it('are on words of their ayah, one book each, in mushaf order', () => {
    lists.forEach((list, i) => {
      const s = i + 1;
      expect(ix.n[i], `surah ${s}`).toBe(list.length);
      let prev = [0, -1];
      for (const [a, from, to, book, meaning] of list) {
        const at = `${s}:${a} ${from}-${to}`;
        expect(a >= 1 && a <= chapters[i].verses, at).toBe(true);
        expect(0 <= from && from <= to && to < gharibWords(verse(s, a)).length, at).toBe(true);
        expect([0, 1], at).toContain(book);
        expect(a > prev[0] || (a === prev[0] && from >= prev[1]), at).toBe(true);
        prev = [a, from];
        expect(meaning.trim().length, at).toBeGreaterThan(1);
        // Cross-references, the books' bare ayah numbers and dangling lead-ins are taken out at build time.
        expect(meaning, at).not.toMatch(/(^|\s)و?انظر\s/);
        expect(meaning, at).not.toMatch(/\[\d+\]/);
        expect(meaning, at).not.toMatch(/(ومنه|قوله)\s*:?\s*$/);
      }
    });
  });

  it('cover most of the Quran, with the source and its versions', () => {
    const total = ix.n.reduce((x, y) => x + y, 0);
    expect(total).toBeGreaterThan(2900);
    expect(new Set(lists.flatMap((l, i) => l.map((e) => `${i + 1}:${e[0]}`))).size).toBeGreaterThan(2000);
    expect(ix.url).toBe('https://quranpedia.net');
    expect(ix.version.meanings).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ix.version.nuzha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ix.books.map((b) => b.author)).toEqual(['ابن الهائم', 'أبو بكر السجستاني']);
  });

  it('are all in the search file, with their words written out', () => {
    expect(rows).toHaveLength(ix.n.reduce((x, y) => x + y, 0));
    const at = new Map(lists.flatMap((l, i) => l.map((e) => [`${i + 1}:${e[0]}:${e[3]}:${e[4]}`, e] as const)));
    for (const [s, a, words, book, meaning] of rows) {
      const e = at.get(`${s}:${a}:${book}:${meaning}`);
      expect(e, `${s}:${a} ${words}`).toBeDefined();
      expect(withoutPauses(words)).toBe(entryWords(verse(s, a), e![1], e![2]));
    }
  });

  it('a passage over several ayat gives each ayah its own words (2:11–15)', () => {
    const at = (a: number) => ayahEntries(lists[1], a).map((e) => [entryWords(verse(2, a), e[1], e[2]), e[4]]);
    expect(at(11)).toContainEqual(['وَإِذَا', 'وقت مستقبل.']);
    expect(at(12)).toContainEqual(['يَشۡعُرُونَ', 'يفطنون.']);
    expect(at(14).map(([w]) => w)).toContain('مُسۡتَهۡزِءُونَ');
    for (const [, m] of [...at(11), ...at(12)]) expect(m).not.toContain('﴿');
  });
});

describe('the words under a tap on the page', () => {
  it('every ayah has as many words on the page as in the text, except the aligned ones', () => {
    for (const [ed, pages] of Object.entries(PRINTS)) {
      const count = new Map<string, number>();
      for (const pg of pages) for (const l of pg.l) if (l.t === 'a') for (const [, vi, end] of l.w) if (!end) count.set(pg.k[vi], (count.get(pg.k[vi]) ?? 0) + 1);
      for (const [key, n] of count) {
        const [s, a] = key.split(':').map(Number);
        expect(n, `${ed} ${key}`).toBe(ix.align[key]?.length ?? gharibWords(verse(s, a)).length);
      }
    }
  });

  it('the aligned ayat map each page word onto a run of text words, all of them in order', () => {
    expect(Object.keys(ix.align)).toEqual(['2:181', '8:6', '13:37', '15:7', '27:20', '36:22', '37:130']);
    for (const [key, map] of Object.entries(ix.align)) {
      const [s, a] = key.split(':').map(Number);
      const n = gharibWords(verse(s, a)).length;
      const covered = new Set<number>();
      let last = -1;
      for (const [f, t] of map) {
        expect(f <= t && f >= last && t < n, key).toBe(true);
        for (let w = f; w <= t; w++) covered.add(w);
        last = t;
      }
      expect(covered.size, key).toBe(n);
    }
    expect(textWordsOf(ix, '2:181', 2)).toEqual([2, 3]);
    expect(textWordsOf(ix, '2:181', 4)).toEqual([5, 5]);
    expect(textWordsOf(ix, '1:1', 3)).toEqual([3, 3]);
  });

  it.each(['1421', '1405'] as const)('%s: the places reach every word of every ayah once, over page breaks too', (ed) => {
    const seen = new Map<string, number[]>();
    for (const pg of PRINTS[ed]) {
      const places = wordPlaces(pg);
      pg.l.forEach((l, li) => {
        if (l.t !== 'a') return;
        l.w.forEach(([, vi, end], wi) => {
          if (end) return;
          const key = pg.k[vi];
          const [s, a] = key.split(':').map(Number);
          const n = ix.align[key]?.length ?? gharibWords(verse(s, a)).length;
          const p = places[li][wi];
          const w = p < 0 ? n + p : p;
          (seen.get(key) ?? seen.set(key, []).get(key)!).push(w);
        });
      });
    }
    expect(seen.size).toBe(6236);
    for (const [key, ws] of seen) expect(ws, key).toEqual(ws.map((_, i) => i));
  });

  it('finds the meaning of the tapped word', () => {
    // 1:7, «ٱلۡمَغۡضُوبِ» (4th from the end): the meaning is on «ٱلۡمَغۡضُوبِ عَلَيۡهِمۡ».
    const at = tappedWords(ix, '1:7', verse(1, 7), -4);
    expect(at).toEqual([5, 5]);
    const hit = entriesOn(ayahEntries(lists[0], 7), at!);
    expect(hit.map((e) => entryWords(verse(1, 7), e[1], e[2]))).toEqual(['ٱلۡمَغۡضُوبِ عَلَيۡهِمۡ']);
    // 37:130: «إِلۡ يَاسِينَ» is one word on the page, two in the text.
    expect(tappedWords(ix, '37:130', verse(37, 130), -1)).toEqual([2, 3]);
    expect(entriesOn(ayahEntries(lists[36], 130), [2, 3])).toHaveLength(1);
    expect(tappedWords(ix, '1:7', verse(1, 7), 9)).toBeNull();
  });
});

describe('words of the text', () => {
  it('a lone rub‘ or sajdah sign is not a word, and pause signs are not shown', () => {
    expect(gharibWords('۞ إِنَّ ٱللَّهَ')).toEqual(['إِنَّ', 'ٱللَّهَ']);
    expect(withoutPauses('مُنتَصِرُونَۗ')).toBe('مُنتَصِرُونَ');
  });
});

describe('searching the meanings', () => {
  const keys = (q: string) => searchGharib(rows, q).map((r) => `${r[0]}:${r[1]}`);

  it('finds a word however the mushaf spells it, with or without the article', () => {
    expect(keys('غساق')).toEqual(expect.arrayContaining(['38:57', '78:25']));
    expect(keys('الصلاة').length).toBeGreaterThan(0);
    expect(keys('عسعس')).toContain('81:17');
    expect(keys('الخنس')).toContain('81:15');
  });

  it('needs every word of the query, and two letters at least', () => {
    expect(keys('المغضوب عليهم')).toContain('1:7');
    expect(keys('المغضوب غساق')).toEqual([]);
    expect(keys('ب')).toEqual([]);
    expect(keys('٢:٢٥٥')).toEqual([]);
  });
});
