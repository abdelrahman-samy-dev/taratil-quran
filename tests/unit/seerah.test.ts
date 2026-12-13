import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { locate, skeletonOf } from '../../scripts/build-seerah.mjs';
import { plainText, segments, type BookIndex, type Chapter } from '../../src/features/seerah/data';

const DIR = join(process.cwd(), 'public', 'data', 'seerah'); // vitest runs from the project root
const read = <T>(path: string) => JSON.parse(readFileSync(join(DIR, path), 'utf8')) as T;
const books = (['qisas', 'fusul'] as const).map((id) => {
  const ix = read<BookIndex>(`${id}/index.json`);
  const chs = ix.parts.flatMap((p) => p.ch).map((c) => ({ ...c, ...read<Chapter>(`${id}/${c.n}.json`) }));
  return { ix, chs };
});
const [qisas, fusul] = books;
const paragraphs = (b: (typeof books)[number]) => b.chs.flatMap((c) => c.b.filter((x): x is string => typeof x === 'string'));

/** The mushaf's text of an ayah range, without diacritics or pause marks, as the check compares it. */
const AYAT = JSON.parse(readFileSync(join(process.cwd(), 'public/data/quran/search.json'), 'utf8')) as [number, number, string][];
const bare = (s: string) => s.replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '').replace(/\s+/g, ' ').trim();
const range = (s: number, a: number, b: number) =>
  bare(
    AYAT.filter(([x, y]) => x === s && y >= a && y <= b)
      .map((r) => r[2])
      .join(' '),
  );

describe('seerah data', () => {
  it('has the 25 stories and the 76 chapters, each with text', () => {
    expect(qisas.chs).toHaveLength(25);
    expect(fusul.chs).toHaveLength(76);
    for (const b of books) for (const c of b.chs) expect(c.b.some((x) => typeof x === 'string' && x.length > 20), c.t).toBe(true);
  });

  it("starts with the author's own text and leaves out the fiqh part of «الفصول»", () => {
    expect(qisas.chs[0].b[0]).toEqual({ h: 'باب ما ورد في خلق آدم عليه السلام' });
    expect(qisas.chs[24].t).toBe('عيسى ابن مريم عليه السلام');
    expect(fusul.chs[0].t).toBe('مقدمة المؤلف');
    const all = JSON.stringify(fusul.chs);
    expect(all).not.toContain('كتاب الطهارة');
    expect(all).not.toContain('خصائص رسول الله صلى الله عليه وسلم ');
  });

  it('names the edition and the licence', () => {
    for (const { ix } of books) {
      expect(ix.license).toBe('CC BY-NC-SA 4.0');
      expect(ix.source).toMatch(/^https:\/\/raw\.githubusercontent\.com\/OpenITI\/0775AH\/[0-9a-f]{40}\//);
      expect(ix.edition).toMatch(/تحقيق/);
    }
  });

  it('keeps no markup from the source file', () => {
    for (const b of books) {
      for (const p of paragraphs(b)) {
        expect(p).not.toMatch(/PageV\d|ms\d|[{}#~]/);
      }
    }
  });

  it('writes every located verse in the mushaf words of the ayat it names', () => {
    let verses = 0;
    let unplaced = 0;
    for (const b of books) {
      for (const p of paragraphs(b)) {
        for (const s of segments(p)) {
          if (s.k !== 'verse') continue;
          verses++;
          if (!s.ref) {
            unplaced++;
            continue;
          }
          expect(s.ref.s).toBeGreaterThanOrEqual(1);
          expect(s.ref.b).toBeGreaterThanOrEqual(s.ref.a);
          const text = bare(s.t.replace(/\s?۝\d+/g, ''));
          expect(range(s.ref.s, s.ref.a, s.ref.b), `${s.ref.s}:${s.ref.a}-${s.ref.b}`).toContain(text);
        }
      }
    }
    expect(verses).toBeGreaterThan(1700);
    expect(unplaced).toBe(3); // the author's own shortened wording, listed by `build-seerah.mjs --check`
  });
});

describe('finding a quotation in the mushaf', () => {
  it('reads the old spellings as the mushaf writes them', () => {
    expect(skeletonOf('ياأيها الناس')).toBe(skeletonOf('يَا أَيُّهَا النَّاسُ'));
    expect(skeletonOf('داود')).toBe(skeletonOf('دَاوُودَ'));
    expect(skeletonOf('بالوادي المقدس')).toBe(skeletonOf('بِالْوَادِ الْمُقَدَّسِ'));
    expect(skeletonOf('سوءة')).toBe(skeletonOf('سَوْأَةَ'));
  });

  it("finds a verse quoted without its opening «و», and a repeated one near the file's reference", () => {
    const runs = locate('خذ بيدك ضغثا فاضرب به ولا تحنث', null);
    expect(runs).not.toBeNull();
    const placed = locate('فبأي آلاء ربكما تكذبان', [55, 40]);
    expect(placed).not.toBeNull();
  });

  it('does not take a reworded quotation for the mushaf', () => {
    expect(locate('قال فإن الله يأتي بالشمس من المشرق فأت بها من المغرب', null)).toBeNull();
  });
});

describe('paragraphs', () => {
  const p = 'كما قال تعالى: ﴿أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِعَادٍ ۝6 إِرَمَ ذَاتِ الْعِمَادِ ۝7﴾⟦89:6-7⟧ أي القبيلة.';

  it('splits text and verses, with the verse place', () => {
    const s = segments(p);
    expect(s.map((x) => x.k)).toEqual(['text', 'verse', 'text']);
    expect(s[1]).toMatchObject({ k: 'verse', ref: { s: 89, a: 6, b: 7 } });
  });

  it('reads as plain text for search', () => {
    expect(plainText(p)).toBe('كما قال تعالى: أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِعَادٍ إِرَمَ ذَاتِ الْعِمَادِ أي القبيلة.');
  });
});
