import { describe, expect, it } from 'vitest';
import { segments, sequence } from '../../src/features/werd/hifz';
import { nextHidden } from '../../src/features/tafsir/text';
import {
  ayahAt,
  formatRange,
  parseRange,
  partStarts,
  rangeTitle,
  rangeTotal,
  surahCount,
  surahRun,
} from '../../src/features/tasmee/range';

describe('تسميع range: address', () => {
  it('reads whole surahs, runs in both directions and ayah spans', () => {
    expect(parseRange('114')).toEqual([{ s: 114, a1: 1, a2: 6 }]);
    expect(parseRange('114-112')).toEqual([
      { s: 114, a1: 1, a2: 6 },
      { s: 113, a1: 1, a2: 5 },
      { s: 112, a1: 1, a2: 4 },
    ]);
    expect(parseRange('112-113')?.map((p) => p.s)).toEqual([112, 113]);
    expect(parseRange('2:1-20,2:255')).toEqual([
      { s: 2, a1: 1, a2: 20 },
      { s: 2, a1: 255, a2: 255 },
    ]);
    expect(parseRange(' 78 , 79:1-10 ')).toEqual([
      { s: 78, a1: 1, a2: 40 },
      { s: 79, a1: 1, a2: 10 },
    ]);
  });

  it('refuses anything that is not a real surah or ayah', () => {
    for (const bad of ['', '0', '115', '1-115', '1:0', '1:8', '1:5-3', '2:1-287', 'abc', '1,,2', '1:2:3', '-1']) {
      expect(parseRange(bad), bad).toBeNull();
    }
    expect(parseRange(undefined)).toBeNull();
    // At most a few hundred parts in one address.
    expect(parseRange(Array.from({ length: 301 }, () => '1').join(','))).toBeNull();
  });

  it('writes runs of whole surahs compactly and reads them back', () => {
    expect(formatRange(surahRun(114, 78))).toBe('114-78');
    expect(formatRange(surahRun(67, 77))).toBe('67-77');
    expect(formatRange(surahRun(36, 36))).toBe('36');
    const mixed = [
      { s: 114, a1: 1, a2: 6 },
      { s: 113, a1: 1, a2: 5 },
      { s: 112, a1: 1, a2: 2 },
    ];
    expect(formatRange(mixed)).toBe('114-113,112:1-2');
    expect(formatRange([{ s: 2, a1: 5, a2: 5 }])).toBe('2:5');
    // Not one step apart: separate parts.
    expect(formatRange(parseRange('1,36,67')!)).toBe('1,36,67');
    for (const r of ['114-78', '2:1-20,2:255', '78:30-40,79-81,82:1-5', '1,2,3']) {
      expect(formatRange(parseRange(r)!)).toBe(r === '1,2,3' ? '1-3' : r);
    }
  });
});

describe('تسميع range: positions', () => {
  const parts = parseRange('114-113,112:1-2')!;
  const starts = partStarts(parts);

  it('counts ayat and surahs', () => {
    expect(rangeTotal(parts)).toBe(13);
    expect(starts).toEqual([1, 7, 12]);
    expect(surahCount(parts)).toBe(3);
    expect(surahCount(parseRange('2:1-5,2:10-12')!)).toBe(1);
    expect(rangeTotal(surahRun(114, 78))).toBe(564);
  });

  it('finds the surah and ayah at each position, across surahs', () => {
    expect(ayahAt(parts, starts, 1)).toEqual({ i: 0, s: 114, a: 1 });
    expect(ayahAt(parts, starts, 6)).toEqual({ i: 0, s: 114, a: 6 });
    expect(ayahAt(parts, starts, 7)).toEqual({ i: 1, s: 113, a: 1 });
    expect(ayahAt(parts, starts, 13)).toEqual({ i: 2, s: 112, a: 2 });
    const mid = parseRange('2:250-252,3:1-2')!;
    expect(ayahAt(mid, partStarts(mid), 3)).toEqual({ i: 0, s: 2, a: 252 });
    expect(ayahAt(mid, partStarts(mid), 4)).toEqual({ i: 1, s: 3, a: 1 });
  });

  it('«أظهر التالية» carries on into the next surah', () => {
    const seen = new Set([1, 2, 3, 4, 5, 6]);
    expect(nextHidden(13, seen, 6)).toBe(7);
    expect(ayahAt(parts, starts, 7).s).toBe(113);
  });
});

describe('تسميع range: wording', () => {
  it('names the range', () => {
    expect(rangeTitle(parseRange('67')!)).toBe('سورة الملك كاملة');
    expect(rangeTitle(parseRange('78:1-16')!)).toBe('سورة النبأ: الآيات ١–١٦');
    expect(rangeTitle(parseRange('2:255')!)).toBe('سورة البقرة: الآية ٢٥٥');
    expect(rangeTitle(parseRange('114-113')!)).toBe('الناس، الفلق');
    expect(rangeTitle(parseRange('114-113,112:1-2')!)).toBe('الناس، الفلق، الإخلاص (١–٢)');
    expect(rangeTitle(parseRange('114-78')!)).toBe('من سورة الناس إلى سورة النبأ');
    expect(rangeTitle(parseRange('80:10-42,81-85,86:1-5')!)).toBe('من سورة عبس الآية ١٠ إلى سورة الطارق الآية ٥');
  });
});

describe('the plan opens its whole portion', () => {
  it('turns a portion across surahs into a range', () => {
    const back = sequence(114, 78);
    // The first day of Juz Amma from An-Nas: An-Nas and Al-Falaq.
    expect(formatRange(segments(back, 0, 11))).toBe('114-113');
    expect(formatRange(segments(back, 0, 13))).toBe('114-113,112:1-2');
    expect(formatRange(segments(back, 8, 20))).toBe('113:3-5,112-111');
    const fwd = sequence(2, 3);
    expect(formatRange(segments(fwd, 280, 290))).toBe('2:281-286,3:1-4');
  });
});
