import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hisnCategory, type HisnData } from '../../src/features/azkar/hisn-data';

const data = JSON.parse(readFileSync('public/data/hisn.json', 'utf8')) as HisnData;
/** Items in the book's order: index + 1 = the book's dhikr number. */
const items = Array.from({ length: 132 }, (_, i) => data.chapters[String(i + 1)].items).flat();

describe('takhrij of Hisn al-Muslim', () => {
  it('covers the book except the dhikrs left out on purpose', () => {
    expect(items).toHaveLength(267);
    const without = items.flatMap((it, i) => (it.s ? [] : [i + 1]));
    expect(without).toEqual([11, 20, 21, 22, 39, 71, 134, 141, 182, 183, 197, 201, 211, 228, 229, 244]);
  });

  it('keeps the book references', () => {
    expect(items[0].s).toBe('البخاري مع الفتح، 11/ 113، برقم 6314، ومسلم، 4/ 2083، برقم 2711');
    expect(items[78].s).toBe('أخرجه البخاري، 7/ 150، برقم 6306'); // سيد الاستغفار
  });

  it('spells out the symbols of the printed book', () => {
    const all = items.map((i) => i.s ?? '').join('\n');
    expect(all).not.toMatch(/[‘’^×]/);
    expect(items[24].s).toContain('عبد العزيز بن باز رحمه الله');
    expect(all).toContain('النبي ﷺ');
  });

  it('reaches the azkar cards', () => {
    expect(hisnCategory(data, 1)!.items[0].src).toBe(items[0].s);
    expect(data.source.takhrij?.license).toBe('GPL-3.0');
  });
});
