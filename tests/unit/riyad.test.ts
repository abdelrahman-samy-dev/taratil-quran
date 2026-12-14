import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CORRECTIONS, applyFixes, parseHeader, parseRiyad, type TextFix } from '../../scripts/build-riyad.mjs';
import { bookBySlug } from '../../src/features/hadith/catalog';
import { buildIndex, indexOfNumber, search } from '../../src/features/hadith/data';
import { rangeLabel, sectionLabel } from '../../src/features/hadith/format';
import { prepareRiyad, type RiyadData } from '../../src/features/hadith/riyad';

const FILE = join(process.cwd(), 'public', 'data', 'riyad.json'); // vitest runs from the project root
const raw = readFileSync(FILE);
const data = JSON.parse(raw.toString('utf8')) as RiyadData;
const abwab = data.kutub.flatMap((k) => k.abwab);
const hadiths = abwab.flatMap((b) => b.h);
const text = (n: number) => hadiths.find((h) => h[0] === n)?.[1] ?? '';
const FIXES = JSON.parse(readFileSync(join(process.cwd(), 'scripts', 'data', 'riyad-fixes.json'), 'utf8')) as TextFix[];
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** A small file in the OpenITI format with the cases the real one has. */
const SAMPLE = `######OpenITI#
#META# 020.BookTITLE	:: رياض الصالحين
#META#Header#End#

### | [مقدمة المؤلف]
# بسم الله الرحمن الرحيم
# إن لله عبادا فطنا%~%طلقوا الدنيا وخافوا الفتنا
### || 1- باب الإخلاص
# قال الله تعالى: {وما أمروا إلا ليعبدوا الله}
~~[البينة: 5]
### ||| 1/1-
# وعن عمر ms002 رضي الله عنه قال: "إنما الأعمال
~~بالنيات" متفق عليه.
### ||| 2/2 -
# وعن عائشة قالت: "يغزو
PageV01P029
# جيش الكعبة" متفق عليه.
PageV01P030
# ومعناه: لا هجرة.
# 3/3-وعن جابر قال: كنا مع النبي في غزاة.
### | كتاب الأدب
### || 2- باب الحياء
# ...
### ||| 2-
# باب الحياء وفضله
### ||| 1/5-
# عن ابن عمر: "دعه فإن الحياء من الإيمان" متفق عليه.
`;

describe('riyad parser', () => {
  const fix = [{ bab: 2, raw: '1/5', n: 4 }];

  it('reads كتب, أبواب, intros and hadith without the markup', () => {
    const { kutub, notes } = parseRiyad(SAMPLE, fix);
    expect(kutub.map((k) => k.t)).toEqual(['المقدمات', 'كتاب الأدب']);
    expect(kutub[0].it).toBe('مقدمة المؤلف');
    expect(kutub[0].i).toBe('بسم الله الرحمن الرحيم\nإن لله عبادا فطنا … طلقوا الدنيا وخافوا الفتنا');
    const [bab1] = kutub[0].abwab;
    expect(bab1.n).toBe(1);
    expect(bab1.t).toBe('باب الإخلاص');
    expect(bab1.i).toBe('قال الله تعالى: {وما أمروا إلا ليعبدوا الله} [البينة: 5]');
    expect(bab1.h[0]).toEqual([1, 'وعن عمر رضي الله عنه قال: "إنما الأعمال بالنيات" متفق عليه.']);
    // A page break inside a sentence is joined; one after a full stop keeps the paragraph.
    expect(bab1.h[1]).toEqual([2, 'وعن عائشة قالت: "يغزو جيش الكعبة" متفق عليه.\nومعناه: لا هجرة.']);
    // A header written at the start of a paragraph.
    expect(bab1.h[2]).toEqual([3, 'وعن جابر قال: كنا مع النبي في غزاة.']);
    expect(notes.some((n) => n.includes('3/3'))).toBe(true);
  });

  it('drops a باب title repeated as a header, and its placeholder', () => {
    const { kutub, notes } = parseRiyad(SAMPLE, fix);
    const bab2 = kutub[1].abwab[0];
    expect(bab2.i).toBeUndefined();
    expect(bab2.h).toEqual([[4, 'عن ابن عمر: "دعه فإن الحياء من الإيمان" متفق عليه.']]);
    expect(notes.some((n) => n.includes('duplicate title of باب 2'))).toBe(true);
  });

  it('refuses a numbering with a gap, and a correction that does not apply', () => {
    expect(() => parseRiyad(SAMPLE, [])).toThrow(/numbering breaks/);
    expect(() => parseRiyad(SAMPLE, [...fix, { bab: 1, raw: '9/9', n: 9 }])).toThrow(/not applied/);
  });

  it('reads every header form found in the file', () => {
    expect(parseHeader('1/681- ')).toEqual({ n: 681, raw: '1/681', inBab: true });
    expect(parseHeader('3/ 15- ')?.n).toBe(15);
    expect(parseHeader('3//701- ')?.n).toBe(701);
    expect(parseHeader('2/2 - ')?.n).toBe(2);
    expect(parseHeader('1/975- 1')?.n).toBe(975);
    expect(parseHeader('416-5/')).toEqual({ n: 416, raw: '5/416', inBab: true });
    expect(parseHeader('346- ')).toEqual({ n: 346, raw: '346', inBab: false });
    expect(parseHeader('foo')).toBeNull();
  });

  it('applies text fixes in order, each to exactly one spot', () => {
    const { kutub } = parseRiyad(SAMPLE, fix);
    applyFixes(kutub, [
      { at: 'preface', from: 'عبادا فطنا', to: 'عبادا فطنا' },
      { at: 't:1', from: 'باب الإخلاص', to: 'باب الإخلاص والنية' },
      { at: 'i:1', from: 'ليعبدوا الله}', to: 'ليعبدوا الله مخلصين}' },
      { at: 'h:2', from: 'جيش الكعبة', to: 'جيش الكعبة،' },
      { at: 'h:2', from: 'الكعبة،"', to: 'الكعبة"' },
      { at: 'h:3', from: ' في غزاة', to: '' },
    ]);
    const [bab1] = kutub[0].abwab;
    expect(bab1.t).toBe('باب الإخلاص والنية');
    expect(bab1.i).toContain('ليعبدوا الله مخلصين} [البينة: 5]');
    expect(bab1.h[1][1]).toMatch(/^وعن عائشة قالت: "يغزو جيش الكعبة" متفق عليه\./);
    expect(bab1.h[2]).toEqual([3, 'وعن جابر قال: كنا مع النبي.']);
  });

  it('refuses a text fix that is missing, ambiguous or aimed at no place', () => {
    const { kutub } = parseRiyad(SAMPLE, fix);
    expect(() => applyFixes(kutub, [{ at: 'h:1', from: 'غير موجود', to: 'x' }])).toThrow(/found 0 times/);
    expect(() => applyFixes(kutub, [{ at: 'h:1', from: 'ال', to: 'x' }])).toThrow(/found 5 times/);
    expect(() => applyFixes(kutub, [{ at: 'h:99', from: 'عمر', to: 'x' }])).toThrow(/unknown place/);
    expect(() => applyFixes(kutub, [{ at: 'i:2', from: 'الحياء', to: 'x' }])).toThrow(/unknown place/);
    expect(() => applyFixes(kutub, [{ at: 'h:4', from: kutub[1].abwab[0].h[0][1], to: ' ' }])).toThrow(/empty/);
  });
});

describe('riyad.json (al-Arnaʾūṭ numbering)', () => {
  it('has the whole book: 18 كتب after المقدمات, 372 أبواب, 1896 hadith', () => {
    expect(data.kutub).toHaveLength(19);
    expect(data.kutub[0].t).toBe('المقدمات');
    expect(data.kutub[1].t).toBe('كتاب الأدب');
    expect(data.kutub[1].abwab[0].n).toBe(84);
    expect(data.kutub[18].t).toBe('كتاب المنثورات والملح');
    expect(data.kutub[18].abwab.map((b) => b.n)).toEqual([370, 371, 372]);
    expect(abwab.map((b) => b.n)).toEqual(Array.from({ length: 372 }, (_, i) => i + 1));
    expect(abwab.filter((b) => !b.h.length).map((b) => b.n)).toEqual([9, 70, 126, 202, 261, 265]);
    expect(hadiths).toHaveLength(1896);
  });

  it('numbers the hadith 1–1896 in order with no gap or repeat', () => {
    expect(hadiths.map((h) => h[0])).toEqual(Array.from({ length: 1896 }, (_, i) => i + 1));
    expect(CORRECTIONS).toHaveLength(12);
  });

  it('starts with «إنما الأعمال بالنيات» and ends with the vision of the believers', () => {
    expect(text(1)).toContain('إنما الأعمال بالنيات');
    expect(text(1)).toContain('متفق على صحته');
    expect(text(1896)).toContain('من النظر إلى ربهم" رواه مسلم.');
    expect(abwab[0].t).toBe('باب الإخلاص وإحضار النية في جميع الأعمال والأقوال والأحوال البارزة والخفية');
    expect(abwab[0].i).toMatch(/^قال الله تعالى: \{وما أمروا إلا ليعبدوا الله/);
    expect(data.kutub[0].it).toBe('مقدمة المؤلف');
    expect(data.kutub[0].i).toMatch(/^بسم الله الرحمن الرحيم\nالحمد لله الواحد القهار/);
  });

  it('puts the corrected and recovered numbers on the right hadith', () => {
    expect(text(61)).toContain('اتق الله حيثما كنت'); // file: 2/62
    expect(text(62)).toContain('يا غلام إني أعلمك كلمات'); // file: 3/63
    expect(text(63)).toMatch(/^الرابع: عن أنس/);
    expect(text(135)).toMatch(/^التاسع عشر:/); // file: 19/139
    expect(text(289)).toContain('دينار أنفقته في سبيل الله'); // file: 1/989
    expect(text(501)).toContain('اللهم اجعل رزق آل محمد قوتا'); // header inside the text
    expect(text(1453)).toContain('بك أصبحنا'); // file: 3/453
    expect(text(1697)).toContain('لا أربح الله تجارتك'); // file: 2/1967
    expect(text(1892)).toContain('ينادي مناد'); // header inside the text
  });

  it('keeps al-Nawawi’s takhrij and leaves no markup or tashkeel', () => {
    expect(text(2)).toMatch(/متفق عليه: هذا لفظ البخاري\.$/);
    const all = [...hadiths.map((h) => h[1]), ...abwab.map((b) => `${b.t}${b.i ?? ''}`)].join('\n');
    expect(all).not.toMatch(/PageV|ms\d|~~|%~%|#|\|/);
    expect(all).not.toMatch(/[ً-ْ]/);
    expect(hadiths.some((h) => /^\d/.test(h[1]))).toBe(false);
  });

  it('carries every text fix exactly once, and only those changes', () => {
    expect(FIXES.length).toBeGreaterThan(300);
    for (const f of FIXES) {
      expect(f.at).toMatch(/^(preface|[hit]:\d+)$/);
      expect(f.from).not.toBe(f.to);
      expect(f.p).toBeGreaterThanOrEqual(1);
      expect(f.p).toBeLessThanOrEqual(552);
      expect(f.why).toBeTruthy();
    }
    // Undo them last to first: each corrected text must be found exactly once.
    const source = applyFixes(
      clone(data.kutub),
      [...FIXES].reverse().map(({ at, from, to }) => ({ at, from: to, to: from })),
    );
    // Applying them again to that text (what the build does) must give the shipped file.
    expect(applyFixes(clone(source), FIXES)).toEqual(data.kutub);
    const numbers = source.flatMap((k) => k.abwab.flatMap((b) => b.h.map((h) => h[0])));
    expect(numbers).toEqual(Array.from({ length: 1896 }, (_, i) => i + 1));
  });

  it('has the corrected wording where the file had slips', () => {
    expect(text(1)).toContain('وأبو الحسين مسلم بن الحجاج');
    expect(text(21)).toContain('بشيء أبدا، فأجمعت صدقه، وأصبح رسول الله صلى الله عليه وسلم قادما');
    expect(text(97)).toContain('الصحة والفراغ "رواه البخاري.');
    expect(text(413)).toContain('صببت');
    expect(text(439)).toMatch(/رواه مسلم\.$/);
    expect(text(446)).toMatch(/^وعن ابن مسعود/);
    expect(abwab[10].i).toContain('هو خيرا وأعظم أجرا} [المزمل: 20]');
    expect(abwab[37].t).toMatch(/^باب وجوب أمره أهله/);
    expect(data.kutub[0].i).toContain('{وما خلقت الجن والإنس إلا ليعبدون');
  });

  it('credits the source and its licence', () => {
    expect(data.source.license).toBe('CC BY-NC-SA 4.0');
    expect(data.source.editor).toBe('شعيب الأرنؤوط');
  });
});

describe('riyad in the reader', () => {
  const info = bookBySlug('riyad')!;
  const book = prepareRiyad(info, data);

  it('is in the catalog with its real count and size', () => {
    expect(info.name).toBe('رياض الصالحين');
    expect(info.local).toBe('/data/riyad.json');
    expect(info.count).toBe(1896);
    expect(info.rawBytes).toBe(raw.byteLength);
  });

  it('becomes one section per باب, grouped by كتاب', () => {
    expect(book.hadiths).toHaveLength(1896);
    expect(book.sections).toHaveLength(372);
    expect(book.groups).toHaveLength(19);
    const s = book.sections[0];
    expect(sectionLabel('riyad', s, 0)).toBe(abwab[0].t);
    expect([s.first, s.last, s.group]).toEqual([1, 12, 0]);
    expect(rangeLabel(s)).toBe('الأحاديث ١–١٢');
    const empty = book.sections[8]; // باب 9 has only al-Nawawi's words
    expect(empty.id).toBe(9);
    expect(empty.start).toBe(empty.end);
    expect(empty.intro).toBeTruthy();
    expect(rangeLabel(empty)).toBe('دون أحاديث مرقّمة');
    expect(book.sections[83].group).toBe(1); // باب 84 opens كتاب الأدب
    expect(book.hadiths[1895].sec).toBe(371);
  });

  it('finds hadith by number and by words without diacritics', async () => {
    expect(indexOfNumber(book.hadiths, 1)).toBe(0);
    expect(indexOfNumber(book.hadiths, 681)).toBe(680);
    expect(indexOfNumber(book.hadiths, 1896)).toBe(1895);
    expect(indexOfNumber(book.hadiths, 1897)).toBe(-1);
    const index = await buildIndex(book.hadiths.map((h) => h.text));
    expect(search(index, 'إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ')).toContain(0);
  });
});
