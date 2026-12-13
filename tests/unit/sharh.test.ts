import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOOKS } from '../../src/features/hadith/catalog';
import { ensureSharhLinks, lines, sharhLinks, type Sharh, type SharhIndex } from '../../src/features/hadith/sharh';

const DIR = join(process.cwd(), 'public', 'data', 'sharh'); // vitest runs from the project root
const read = <T>(path: string) => JSON.parse(readFileSync(join(DIR, path), 'utf8')) as T;
const index = read<SharhIndex>('index.json');
const buckets = Array.from({ length: index.buckets }, (_, i) => read<Record<string, Sharh>>(`${i}.json`));
const entry = (id: number) => buckets[id % index.buckets][id];
const links = Object.fromEntries(BOOKS.map((b) => [b.slug, read<Record<string, number>>(`links/${b.slug}.json`)]));

describe('sharh data', () => {
  it('names the edition it was built from', () => {
    expect(index.source).toBe('موسوعة الأحاديث النبوية');
    expect(index.site).toMatch(/^https:\/\/hadeethenc\.com\//);
    expect(index.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(index.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has a links file for every book, and every link has its entry', () => {
    const ids = new Set<number>();
    for (const [book, map] of Object.entries(links)) {
      for (const [n, id] of Object.entries(map)) {
        expect(entry(id), `${book} ${n} → ${id}`).toBeDefined();
        ids.add(id);
      }
    }
    expect(ids.size).toBe(index.count);
    const stored = buckets.reduce((sum, b) => sum + Object.keys(b).length, 0);
    expect(stored).toBe(index.count); // nothing stored that no hadith links to
  });

  it('keeps every entry whole, with its page on the site', () => {
    for (const b of buckets) {
      for (const e of Object.values(b)) {
        expect(e.t && e.h && e.e).toBeTruthy();
        expect(e.u).toMatch(/^https:\/\/hadeethenc\.com\//);
      }
    }
  });

  it('links the first hadith of the Forty to its explanation', () => {
    const e = entry(links.nawawi['1']);
    expect(e.t).toContain('إنما الأعمال بالنيات');
  });
});

describe('lines', () => {
  it('splits a list field and drops the empty placeholders', () => {
    expect(lines('أولًا\n...\n\n  ثانيًا  \n.')).toEqual(['أولًا', 'ثانيًا']);
    expect(lines('...')).toEqual([]);
  });
});

describe('ensureSharhLinks', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('treats a missing links file as a book with no explanations', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    ensureSharhLinks('no-such-book');
    await vi.waitFor(() => expect(sharhLinks.value['no-such-book']).toEqual({}));
  });

  it('loads a book once', async () => {
    const fetch = vi.fn(async () => Response.json({ '1': 7 }));
    vi.stubGlobal('fetch', fetch);
    ensureSharhLinks('test-book');
    ensureSharhLinks('test-book');
    await vi.waitFor(() => expect(sharhLinks.value['test-book']).toEqual({ '1': 7 }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
