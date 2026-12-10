/**
 * Which «حديث اليوم» to show on a date. Pure (no network, no DOM) so the push
 * server picks the same hadith the app shows on that day.
 */

export const DAILY_POOLS = [
  { slug: 'nawawi', name: 'الأربعون النووية', count: 42 },
  { slug: 'qudsi', name: 'الأحاديث القدسية', count: 40 },
] as const;

/** Days since 1970-01-01 for the *local* calendar date. */
export function dayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Which hadith to show on a given date (pure, no network). */
export function pickDaily(date: Date = new Date()): { book: string; bookName: string; number: number } {
  const d = dayNumber(date);
  const pool = DAILY_POOLS[((d % 2) + 2) % 2];
  const number = (Math.floor(d / 2) % pool.count) + 1;
  return { book: pool.slug, bookName: pool.name, number };
}
