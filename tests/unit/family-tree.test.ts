import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bare, findQuote } from '../../scripts/build-family-trees.mjs';
import { CITES, NASAB, PROPHETS, SOURCES, UNPLACED } from '../../scripts/family-trees.mjs';
import { plainText, type BookIndex, type Chapter } from '../../src/features/seerah/data';
import { TREES, buildTree, citeHref, storyHref, walk, type Person } from '../../src/features/seerah/tree/data';

const DIR = join(process.cwd(), 'public', 'data', 'seerah'); // vitest runs from the project root
const read = <T>(path: string) => JSON.parse(readFileSync(join(DIR, path), 'utf8')) as T;
const books = Object.fromEntries(
  (['qisas', 'fusul'] as const).map((id) => {
    const ix = read<BookIndex>(`${id}/index.json`);
    const chs = ix.parts.flatMap((p) => p.ch).map((c) => ({ ...c, ...read<Chapter>(`${id}/${c.n}.json`) }));
    return [id, chs];
  }),
);

const trees = { prophets: TREES.prophets, nasab: TREES.nasab };
const everyone: Person[] = [...TREES.prophets, ...TREES.unplaced, ...TREES.nasab];
const citesOf = (p: Person) => [...(p.link?.cites ?? []), ...(p.note?.cites ?? [])];
const blockText = (b: Chapter['b'][number]) => bare(plainText(typeof b === 'string' ? b : b.h));

/** Words a name is built of that change with the grammar or need not be quoted: «بن», «أبو», «ذو»… */
const PARTICLES = new Set(['بن', 'بنت', 'ابن', 'أبو', 'أبا', 'أبي', 'أم', 'ذو', 'ذا', 'ذي']);

describe('family trees: shape', () => {
  for (const [id, people] of Object.entries(trees)) {
    it(`${id}: unique ids, one root, every parent listed, no cycles`, () => {
      const ids = people.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(people.filter((p) => !p.parent)).toHaveLength(1);
      for (const p of people) if (p.parent) expect(ids, p.id).toContain(p.parent);
      // A cycle would leave its people out of the tree that hangs from the root.
      const root = buildTree(people);
      expect(walk(root)).toHaveLength(people.length);
    });
  }

  it('puts the root first and every child after its parent', () => {
    for (const people of Object.values(trees)) {
      const seen = new Set<string>();
      for (const p of people) {
        if (p.parent) expect(seen.has(p.parent), `${p.id} before ${p.parent}`).toBe(true);
        seen.add(p.id);
      }
    }
  });

  it('buildTree refuses a second root or a missing parent', () => {
    const a: Person = { id: 'a', name: 'أ' };
    expect(() => buildTree([a, { id: 'b', name: 'ب' }])).toThrow(/two roots/);
    expect(() => buildTree([a, { id: 'b', name: 'ب', parent: 'x' }])).toThrow(/no parent/);
    expect(walk(buildTree([a, { id: 'b', name: 'ب', parent: 'a' }])).map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('places every prophet named in the Quran, in the tree or among those with no lineage', () => {
    // prettier-ignore
    const QURAN = [
      'آدم', 'إدريس', 'نوح', 'هود', 'صالح', 'إبراهيم', 'لوط', 'إسماعيل', 'إسحاق', 'يعقوب', 'يوسف', 'أيوب', 'شعيب',
      'موسى', 'هارون', 'ذو الكفل', 'داود', 'سليمان', 'إلياس', 'اليسع', 'يونس', 'زكريا', 'يحيى', 'عيسى', 'محمد',
    ];
    const placed = [...TREES.prophets, ...TREES.unplaced].filter((p) => p.hon).map((p) => p.name);
    for (const name of QURAN) expect(placed, name).toContain(name);
    expect(TREES.prophets.filter((p) => p.prophet)).toHaveLength(QURAN.length - TREES.unplaced.length);
  });

  it('keeps the part of the nasab beyond ʿAdnan out, and marks it disputed', () => {
    const adnan = TREES.nasab.find((p) => p.id === 'adnan')!;
    expect(adnan.parent).toBe('ismail');
    expect(adnan.link?.gap).toBe(true);
    expect(adnan.link?.disputed).toBeTruthy();
    expect(adnan.link?.via).toBeUndefined();
    const muhammad = TREES.nasab.find((p) => p.id === 'muhammad')!;
    const line: string[] = [];
    for (let p: Person | undefined = muhammad; p; p = TREES.nasab.find((x) => x.id === p!.parent)) line.push(p.name);
    expect(line.slice(0, 4)).toEqual(['محمد', 'عبد الله', 'عبد المطلب', 'هاشم']);
    expect(line.at(-2)).toBe('عدنان');
    expect(line).toHaveLength(23); // محمد … عدنان (21) and إسماعيل
  });
});

describe('family trees: sources', () => {
  it('gives every link but the root a source, and every source key a quotation', () => {
    for (const p of everyone) {
      if (p.parent) expect(p.link?.cites.length, p.id).toBeGreaterThan(0);
      if (p.note) expect(p.note.cites.length, p.id).toBeGreaterThan(0);
      for (const k of citesOf(p)) expect(TREES.cites[k], `${p.id}: ${k}`).toBeDefined();
    }
    for (const p of TREES.unplaced) {
      expect(p.parent).toBeUndefined();
      expect(p.note?.cites.length).toBeGreaterThan(0);
    }
  });

  it('places every quotation in its source: volume and page, or the place by hand', () => {
    for (const [k, c] of Object.entries(TREES.cites)) {
      expect(TREES.sources[c.s], k).toBeDefined();
      if (c.loc) continue;
      expect(c.v, k).toBeGreaterThan(0);
      expect(c.pg?.length, k).toBeGreaterThan(0);
    }
    expect(TREES.cites.bukhari.loc).toContain('باب مبعث النبي');
  });

  it("finds every quotation of «البداية» and «الفصول» in the app's own copy, where it links", () => {
    for (const [k, c] of Object.entries(TREES.cites)) {
      const app = SOURCES[c.s].app;
      if (!app) {
        expect(c.at, k).toBeUndefined();
        continue;
      }
      expect(c.at, k).toBeDefined();
      const at = c.at!;
      expect(at.b).toBe(app);
      const ch = books[at.b].find((x) => x.n === at.n);
      expect(ch, k).toBeDefined();
      // The passage starts in block p and may run on over the next three.
      const text = ch!.b.slice(at.p, at.p + 4).map(blockText).join(' ');
      const hit = findQuote(text, c.q);
      expect(hit, k).not.toBeNull();
      expect(hit![0], `${k} starts in block ${at.p}`).toBeLessThan(blockText(ch!.b[at.p]).length);
      expect(citeHref(at)).toBe(`/seerah/${at.b}/${at.n}?p=${at.p}`);
    }
  });

  it('writes every name as its quotations write it', () => {
    for (const p of everyone) {
      if (p.kind === 'group') continue; // «أعمامه», «أزواجه»: a heading, not a name
      if (!citesOf(p).length) continue; // a root: آدم, and إسماعيل over the nasab
      const text = citesOf(p)
        .map((k) => bare(TREES.cites[k].q))
        .join(' | ');
      const words = [p.name, p.aka ?? '', ...(p.link?.via ?? [])]
        .flatMap((n) => bare(n).split(' '))
        .filter((w) => w && !PARTICLES.has(w));
      // A whole word, perhaps after «و» (والزبير) or with the accusative alif (وحجلا).
      for (const w of words) expect(` ${text} `, `${p.id}: «${w}»`).toMatch(new RegExp(` و?${w}ا? `));
    }
  });

  it('says why a disputed link is disputed, and quotes the words it puts in a scholar’s mouth', () => {
    const quoted = (s = '') => [...s.matchAll(/«([^»]+)»/g)].map((m) => m[1]);
    const BOOK_TITLES = new Set(['البداية', 'الفصول']);
    for (const p of everyone) {
      if (p.link?.disputed) expect(p.link.disputed.length, p.id).toBeGreaterThan(20);
      if (p.note?.disputed) expect(p.note.text.length, p.id).toBeGreaterThan(10);
      const text = citesOf(p)
        .map((k) => bare(TREES.cites[k].q))
        .join(' | ');
      for (const part of [p.link?.text, p.link?.disputed, p.note?.text])
        for (const q of quoted(part)) if (!BOOK_TITLES.has(q)) expect(text, `${p.id}: «${q}»`).toContain(bare(q));
    }
  });

  it('lists every source it quotes, with an edition and a pinned address', () => {
    const used = new Set(Object.values(TREES.cites).map((c) => c.s));
    for (const s of used) {
      const src = TREES.sources[s];
      expect(src.title && src.author && src.edition, s).toBeTruthy();
      expect(src.url, s).toMatch(/^https:\/\/raw\.githubusercontent\.com\/OpenITI\/\d{4}AH\/[0-9a-f]{40}\//);
      expect(src.license).toBe('CC BY-NC-SA 4.0');
    }
  });
});

describe('family trees: links into the app', () => {
  it("links every story to a chapter that exists, and a prophet's to his own story", () => {
    const SHARED: Record<string, string> = { harun: 'موسى' }; // told in his brother's chapter
    for (const p of everyone) {
      if (!p.story) continue;
      const href = storyHref(p.story);
      if (p.story.n === undefined) {
        expect(href, p.id).toMatch(/^\/seerah(\/fusul)?$/);
        continue;
      }
      const ch = books[p.story.b].find((c) => c.n === p.story!.n);
      expect(ch, p.id).toBeDefined();
      expect(href).toBe(`/seerah/${p.story.b}/${p.story.n}`);
      expect(ch!.t, p.id).toContain(SHARED[p.id] ?? p.name);
    }
  });
});

describe('family trees: build', () => {
  it('is the spec in scripts/family-trees.mjs, rebuilt (run node scripts/build-family-trees.mjs)', () => {
    const strip = (people: object[]) => JSON.parse(JSON.stringify(people));
    expect(TREES.prophets).toEqual(strip(PROPHETS));
    expect(TREES.unplaced).toEqual(strip(UNPLACED));
    expect(TREES.nasab).toEqual(strip(NASAB));
    expect(Object.keys(TREES.cites).sort()).toEqual(Object.keys(CITES).sort());
    for (const [k, c] of Object.entries(CITES) as [string, { s: string; q: string; loc?: string }][]) {
      expect(TREES.cites[k].q, k).toBe(c.q);
      expect(TREES.cites[k].s, k).toBe(c.s);
    }
    expect(Object.keys(TREES.sources).sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it('findQuote matches whole words, in order, with «…» for words left out', () => {
    const text = bare('قال ابن إسحاق: هو نوح بن لامك بن متوشلخ بن خنوخ، وهو إدريس النبي');
    expect(findQuote(text, 'نوح بن لامك')).not.toBeNull();
    expect(findQuote(text, 'نُوحُ بْنُ لَامَكَ')).not.toBeNull(); // diacritics do not count
    expect(findQuote(text, 'نوح بن لامك … وهو إدريس')).not.toBeNull();
    expect(findQuote(text, 'وهو إدريس … نوح بن لامك')).toBeNull(); // out of order
    expect(findQuote(text, 'وح بن لامك')).toBeNull(); // part of a word
    expect(findQuote(text, 'نوح بن متوشلخ')).toBeNull();
    const far = `نوح ${'كلمة '.repeat(500)}إدريس`;
    expect(findQuote(far, 'نوح … إدريس')).toBeNull(); // pieces of one passage, not of a book
  });
});
