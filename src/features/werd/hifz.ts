/**
 * Memorisation plan (خطة الحفظ).
 *
 * The plan walks a sequence of surahs (forwards, or backwards from An-Nas the
 * way most learners start) and counts positions in ayat along it. Daily
 * portions are cut by mushaf lines (public/data/quran/lines.json, built by
 * scripts/build-hifz-lines.mjs) and always end on a full ayah.
 *
 * Each day has three tasks:
 * - new: the next portion after what is already memorised;
 * - near review: everything memorised on the last five days with a new portion;
 * - far review: a rotating window over everything memorised before that.
 */
import { signal } from '@preact/signals';
import { arNum, plural } from '../../lib/arabic';
import { fetchJSON } from '../../lib/net';
import { persisted } from '../../lib/storage';
import { chapter } from '../../quran/data';

export interface HifzDay {
  /** New portion memorised today: [from, to) positions. */
  n?: [number, number];
  /** Far review done today: [from, to). */
  r?: [number, number];
  /** Near review done today. */
  q?: 1;
}

export interface HifzPlan {
  /** Day key the plan started. */
  start: string;
  /** First surah memorised. */
  first: number;
  /** Last surah, inclusive. first > last walks backwards (An-Nas first). */
  last: number;
  /** New lines per day. */
  daily: number;
  /** Far-review lines per day. */
  review: number;
  /** Ayat memorised so far, counted along the sequence. */
  pos: number;
  /** Where the next far review starts. */
  rev: number;
  days: Record<string, HifzDay>;
}

export const hifzPlan = persisted<HifzPlan | null>('hifz', null);

/**
 * The next new portion, as words («الناس، الفلق»), for the daily reminder.
 * Kept by the plan card, which has the line data to cut portions.
 */
export const hifzNextLabel = persisted<string>('hifz:next', '');

/** Lines per ayah, per surah (index 0 = Al-Fatiha). */
export type LineWeights = number[][];

export const lineWeights = signal<LineWeights | null>(null);

export function loadLineWeights(): Promise<LineWeights> {
  return fetchJSON<LineWeights>('/data/quran/lines.json').then((w) => (lineWeights.value = w));
}

/** Near review covers the portions of this many previous study days. */
export const NEAR_DAYS = 5;

export interface Scope {
  id: string;
  first: number;
  last: number;
  label: string;
  hint: string;
}

export const SCOPES: Scope[] = [
  { id: 'amma', first: 114, last: 78, label: 'جزء عمّ', hint: 'من سورة الناس إلى سورة النبأ' },
  { id: 'amma-tabarak', first: 114, last: 67, label: 'جزء عمّ وجزء تبارك', hint: 'من سورة الناس إلى سورة الملك' },
  { id: 'all-back', first: 114, last: 1, label: 'القرآن كاملاً من آخره', hint: 'من سورة الناس إلى سورة الفاتحة' },
  { id: 'all', first: 1, last: 114, label: 'القرآن كاملاً من أوله', hint: 'من سورة الفاتحة إلى سورة الناس' },
];

export const DAILY_PRESETS = [
  { lines: 3.75, label: 'ربع صفحة' },
  { lines: 7.5, label: 'نصف صفحة' },
  { lines: 15, label: 'صفحة' },
  { lines: 30, label: 'صفحتان' },
] as const;

export const REVIEW_PRESETS = [
  { lines: 15, label: 'صفحة' },
  { lines: 30, label: 'صفحتان' },
  { lines: 75, label: 'ربع جزء' },
  { lines: 150, label: 'نصف جزء' },
] as const;

export function amountLabel(lines: number, presets: readonly { lines: number; label: string }[]): string {
  return presets.find((p) => p.lines === lines)?.label ?? `${arNum(Math.round(lines))} سطراً`;
}

/* ── Sequence ────────────────────────────────────────────────────────────── */

export interface Seq {
  surahs: number[];
  /** Position of each surah's first ayah. */
  offsets: number[];
  total: number;
}

export function sequence(first: number, last: number): Seq {
  const step = first <= last ? 1 : -1;
  const surahs: number[] = [];
  const offsets: number[] = [];
  let total = 0;
  for (let s = first; ; s += step) {
    surahs.push(s);
    offsets.push(total);
    total += chapter(s).verses;
    if (s === last) break;
  }
  return { surahs, offsets, total };
}

/** Surah and ayah at a position (0 ≤ pos < total). */
export function locate(seq: Seq, pos: number): { s: number; a: number } {
  let i = seq.offsets.length - 1;
  while (i > 0 && seq.offsets[i] > pos) i--;
  return { s: seq.surahs[i], a: pos - seq.offsets[i] + 1 };
}

function weight(seq: Seq, w: LineWeights, pos: number): number {
  const { s, a } = locate(seq, pos);
  return w[s - 1]?.[a - 1] ?? 1;
}

/** Mushaf lines in [from, to). */
export function linesIn(seq: Seq, w: LineWeights, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += weight(seq, w, i);
  return sum;
}

/**
 * End (exclusive) of a portion of about `target` lines starting at `from`.
 * Always at least one ayah; stops at a surah's end when the portion is already
 * most of the way there, and swallows a very short rest of the surah so no
 * day is left with a crumb.
 */
export function cut(seq: Seq, w: LineWeights, from: number, target: number, limit = seq.total): number {
  let acc = 0;
  let i = from;
  while (i < limit) {
    const wi = weight(seq, w, i);
    if (acc > 0 && acc + wi > target * 1.25 && acc >= target * 0.5) break;
    acc += wi;
    i++;
    if (acc >= target) break;
    const { s, a } = locate(seq, i - 1);
    if (a === chapter(s).verses && acc >= target * 0.7) break;
  }
  if (i < limit && i > from) {
    const { s, a } = locate(seq, i - 1);
    const left = chapter(s).verses - a;
    if (left > 0 && i + left <= limit) {
      const rest = linesIn(seq, w, i, i + left);
      const acc = linesIn(seq, w, from, i);
      // A crumb of the surah, or its single last ayah when the day stays reasonable.
      if (rest <= Math.min(2, target * 0.35) || (left === 1 && acc + rest <= target * 1.5)) i += left;
    }
  }
  return i;
}

/* ── Today ───────────────────────────────────────────────────────────────── */

export interface Task {
  from: number;
  to: number;
  done: boolean;
}

export interface HifzToday {
  /** null when the whole plan is memorised. */
  fresh: Task | null;
  near: Task | null;
  far: Task | null;
}

/** Position memorised before today's new portion. */
function posBefore(plan: HifzPlan, today: string): number {
  return plan.days[today]?.n?.[0] ?? plan.pos;
}

/** Start of the near-review window: the first of the last NEAR_DAYS study days before today. */
export function nearStart(plan: HifzPlan, today: string): number {
  const before = posBefore(plan, today);
  const studied = Object.keys(plan.days)
    .filter((k) => k < today && plan.days[k].n)
    .sort()
    .slice(-NEAR_DAYS);
  if (!studied.length) return before;
  return Math.min(before, ...studied.map((k) => plan.days[k].n![0]));
}

export function todayTasks(plan: HifzPlan, seq: Seq, w: LineWeights, today: string): HifzToday {
  const day = plan.days[today] ?? {};
  const before = posBefore(plan, today);

  let fresh: Task | null = null;
  if (day.n) fresh = { from: day.n[0], to: day.n[1], done: true };
  else if (plan.pos < seq.total) fresh = { from: plan.pos, to: cut(seq, w, plan.pos, plan.daily), done: false };

  const ns = nearStart(plan, today);
  const near: Task | null = ns < before ? { from: ns, to: before, done: !!day.q } : null;

  let far: Task | null = null;
  if (day.r) far = { from: day.r[0], to: day.r[1], done: true };
  else if (ns > 0) {
    const start = plan.rev < ns ? plan.rev : 0;
    far = { from: start, to: cut(seq, w, start, plan.review, ns), done: false };
  }
  return { fresh, near, far };
}

/* ── Updates (pure: return the next plan) ────────────────────────────────── */

function withDay(plan: HifzPlan, today: string, change: (d: HifzDay) => HifzDay): HifzPlan {
  const next = change({ ...(plan.days[today] ?? {}) });
  const days = { ...plan.days };
  if (next.n || next.r || next.q) days[today] = next;
  else delete days[today];
  return { ...plan, days };
}

export function markFresh(plan: HifzPlan, t: Task, today: string): HifzPlan {
  return { ...withDay(plan, today, (d) => ({ ...d, n: [t.from, t.to] })), pos: t.to };
}

export function undoFresh(plan: HifzPlan, today: string): HifzPlan {
  const n = plan.days[today]?.n;
  if (!n) return plan;
  return { ...withDay(plan, today, ({ n: _, ...d }) => d), pos: n[0] };
}

export function markNear(plan: HifzPlan, today: string, done: boolean): HifzPlan {
  return withDay(plan, today, ({ q: _, ...d }) => (done ? { ...d, q: 1 } : d));
}

export function markFar(plan: HifzPlan, t: Task, today: string): HifzPlan {
  return { ...withDay(plan, today, (d) => ({ ...d, r: [t.from, t.to] })), rev: t.to };
}

export function undoFar(plan: HifzPlan, today: string): HifzPlan {
  const r = plan.days[today]?.r;
  if (!r) return plan;
  return { ...withDay(plan, today, ({ r: _, ...d }) => d), rev: r[0] };
}

/**
 * The memorisation reminder's body and the day it is not needed: the last day a
 * new portion was memorised (once the plan is complete, the last review day).
 */
export function reminderOf(plan: HifzPlan, label: string): { text: string; done: string } {
  const complete = plan.pos >= sequence(plan.first, plan.last).total;
  const done =
    Object.keys(plan.days)
      .filter((k) => (complete ? plan.days[k].q || plan.days[k].r : plan.days[k].n))
      .sort()
      .pop() ?? '';
  const text = complete
    ? 'أتممت خطة الحفظ، فراجع اليوم ما حفظته ليبقى ثابتًا.'
    : label
      ? `الحفظ الجديد اليوم: ${label}.`
      : '';
  return { text, done };
}

/** Days on which a new portion was memorised. */
export const studyDays = (plan: HifzPlan) => Object.values(plan.days).filter((d) => d.n).length;

/* ── Wording ─────────────────────────────────────────────────────────────── */

export const countAyat = (n: number) => plural(n, 'آية واحدة', 'آيتان', 'آيات', 'آية');
export const countSurahs = (n: number) => plural(n, 'سورة واحدة', 'سورتان', 'سور', 'سورة');

/** [from, to) along the plan, as stretches of ayat inside one surah each, in order. */
export function segments(seq: Seq, from: number, to: number): { s: number; a1: number; a2: number }[] {
  const parts: { s: number; a1: number; a2: number }[] = [];
  for (let i = from; i < to; ) {
    const { s, a } = locate(seq, i);
    const end = Math.min(to, i + chapter(s).verses - a + 1);
    parts.push({ s, a1: a, a2: a + (end - i) - 1 });
    i = end;
  }
  return parts;
}

/** "سورة النبأ: الآيات ١–١٦"، "سورة الناس كاملة"، "الناس، الفلق، الإخلاص (١–٢)" */
export function rangeLabel(seq: Seq, from: number, to: number): string {
  const parts = segments(seq, from, to);
  const full = (p: (typeof parts)[number]) => p.a1 === 1 && p.a2 === chapter(p.s).verses;
  const span = (p: (typeof parts)[number]) => (p.a1 === p.a2 ? arNum(p.a1) : `${arNum(p.a1)}–${arNum(p.a2)}`);
  if (parts.length === 1) {
    const p = parts[0];
    const name = `سورة ${chapter(p.s).ar}`;
    if (full(p)) return `${name} كاملة`;
    return p.a1 === p.a2 ? `${name}: الآية ${arNum(p.a1)}` : `${name}: الآيات ${span(p)}`;
  }
  return parts.map((p) => (full(p) ? chapter(p.s).ar : `${chapter(p.s).ar} (${span(p)})`)).join('، ');
}

export function scopeLabel(plan: Pick<HifzPlan, 'first' | 'last'>): string {
  const preset = SCOPES.find((s) => s.first === plan.first && s.last === plan.last);
  if (preset) return preset.label;
  if (plan.first === plan.last) return `سورة ${chapter(plan.first).ar}`;
  return `من سورة ${chapter(plan.first).ar} إلى سورة ${chapter(plan.last).ar}`;
}
