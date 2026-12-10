import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import raw from '../../public/data/asma.json';
import { type AsmaData, asmaKey, searchAsma } from '../../src/features/asma/asma-data';
import { stripDiacritics } from '../../src/lib/arabic';

const data = raw as AsmaData;
const names = data.names;

/** al-Khaṭṭābī's chapter after markup clean-up, one entry per line: «[2-3] text». */
const source = readFileSync('scripts/data/khattabi-asma.txt', 'utf8');
const entries = new Map<number, string>();
for (const line of source.split('\n')) {
  const m = line.match(/^\[([\d-]+)\] (.+)$/);
  if (m) for (const n of m[1].split('-')) entries.set(Number(n), m[2]);
}

const TASHKEEL = /[ًٌٍَُِّْ]/;

describe('asma data', () => {
  it('has the 100 entries of the book, in its order, الله first', () => {
    expect(names).toHaveLength(100);
    expect(names.map((x) => x.n)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    expect(stripDiacritics(names[0].name)).toBe('الله');
    expect(entries.size).toBe(100);
  });

  it('has unique names, all with tashkeel', () => {
    expect(new Set(names.map((x) => x.name)).size).toBe(100);
    expect(new Set(names.map((x) => asmaKey(x.name))).size).toBe(100);
    for (const x of names) expect(x.name, `${x.n}`).toMatch(TASHKEEL);
  });

  it('heads each entry of the book with its own name', () => {
    for (const x of names) expect(asmaKey(entries.get(x.n)!.slice(0, 60)), `${x.n}`).toContain(asmaKey(x.name));
  });

  it('quotes al-Khattabi verbatim: every explanation is a piece of its own entry', () => {
    for (const x of names) {
      expect(x.text.trim(), `${x.n}`).not.toBe('');
      expect(x.text.length, `${x.n}`).toBeLessThanOrEqual(400);
      expect(source.includes(x.text), `${x.n} not in the source`).toBe(true);
      expect(entries.get(x.n)!.includes(x.text), `${x.n} not in its own entry`).toBe(true);
      expect(x.text, `${x.n} carries markup`).not.toMatch(/\(\d+\)|[[\]]|PageV|ms\d/);
    }
  });

  it('pairs names explained in one passage both ways, with the same words', () => {
    const paired = names.filter((x) => x.with);
    expect(paired.map((x) => x.n)).toEqual([21, 22, 25, 26, 72, 73, 92, 93]);
    for (const x of paired) {
      const other = names.find((y) => y.n === x.with)!;
      expect(other.with).toBe(x.n);
      expect(other.text).toBe(x.text);
    }
  });

  it('credits the source and its licence', () => {
    expect(data.source.book).toBe('شأن الدعاء');
    expect(data.source.corpus).toBe('OpenITI');
    expect(data.source.license).toBe('CC BY-NC-SA 4.0');
  });
});

describe('searchAsma', () => {
  it('ignores tashkeel and finds the exact name first', () => {
    expect(searchAsma(names, 'الرحمن')[0].n).toBe(2);
    expect(searchAsma(names, 'الرَّحْمَنُ')[0].n).toBe(2);
    expect(searchAsma(names, 'رحمن')[0].n).toBe(2);
    expect(searchAsma(names, 'العلي').map((x) => x.n)).toEqual([37, 20]);
  });

  it('normalises alef and hamza forms', () => {
    expect(searchAsma(names, 'الاحد').map((x) => x.n)).toEqual([68, 67]); // الأحد, then الواحد (contains «احد»)
    expect(searchAsma(names, 'الأخر').map((x) => x.n)).toEqual([75]);
    expect(searchAsma(names, 'الرءوف').map((x) => x.n)).toEqual([84]);
    expect(searchAsma(names, 'البارى').map((x) => x.n)).toEqual([13]);
    expect(searchAsma(names, 'الاكرام').map((x) => x.n)).toEqual([86]);
  });

  it('finds a name by its number and returns everything for an empty query', () => {
    expect(searchAsma(names, '٣٣').map((x) => x.n)).toEqual([33]);
    expect(searchAsma(names, '100').map((x) => x.n)).toEqual([100]);
    expect(searchAsma(names, '  ')).toHaveLength(100);
    expect(searchAsma(names, 'شيء لا يوجد')).toEqual([]);
  });
});

describe('misprints', () => {
  it('reads «المنفرد بالمعنى» in الأحد, as the sentence is quoted elsewhere', () => {
    const ahad = names.find((x) => x.n === 68)!;
    expect(ahad.text).toContain('والأحد: هو المنفرد بالمعنى لا يشاركه فيه أحد');
    expect(source).not.toContain('بالمغنى');
  });
});
