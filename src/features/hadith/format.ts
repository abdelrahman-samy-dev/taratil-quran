import { persisted } from '../../lib/storage';
import { arNum, plural } from '../../lib/arabic';
import { sectionTitle, type BookInfo } from './catalog';
import type { Section } from './data';

/** Last hadith number seen per book: { bukhari: 123 }. */
export const lastRead = persisted<Record<string, number>>('hadith:last', {});

/** 402.2 → ٤٠٢٫٢ */
export function num(n: number | string): string {
  return arNum(String(n)).replace('.', '٫');
}

export function hadithCount(n: number): string {
  return plural(n, 'حديث واحد', 'حديثان', 'أحاديث', 'حديثًا');
}

/** «٧٥٦٣ حديثًا»، with how many of those numbers the source has no text for. */
export function bookCount(b: BookInfo): string {
  const n = hadithCount(b.count);
  return b.missing ? `${n}، منها ${arNum(b.missing)} بلا نص في المصدر` : n;
}

/** «الحديث ٩٠٧: نصّه غير متوفر في المصدر.» for a run of numbers without text. */
export function gapLabel(g: { from: number; to: number; count: number }): string {
  if (g.count === 1) return `الحديث ${num(g.from)}: نصّه غير متوفر في المصدر.`;
  if (g.count === 2) return `الحديثان ${num(g.from)} و${num(g.to)}: نصّهما غير متوفر في المصدر.`;
  return `الأحاديث من ${num(g.from)} إلى ${num(g.to)} (${hadithCount(g.count)}): نصوصها غير متوفرة في المصدر.`;
}

export function compilerLine(b: BookInfo): string {
  return b.died ? `${b.compiler} (ت ${arNum(b.died)}هـ)` : b.compiler;
}

/** The book's own title (a باب), «كتاب الإيمان» for books with verified titles, otherwise «الكتاب ٣». */
export function sectionLabel(slug: string, s: Section, index: number): string {
  return s.title ?? sectionTitle(slug, s.id) ?? `الكتاب ${arNum(index + 1)}`;
}

export function rangeLabel(s: Section): string {
  if (s.end === s.start) return 'دون أحاديث مرقّمة';
  return s.first === s.last ? `الحديث ${num(s.first)}` : `الأحاديث ${num(s.first)}–${num(s.last)}`;
}

/** Abd al-Baqi number "8.01" → ٨ (sub-narrations share the main number). */
export function altLabel(alt: string): string {
  const main = Math.floor(Number.parseFloat(alt));
  return Number.isFinite(main) ? arNum(main) : arNum(alt);
}
