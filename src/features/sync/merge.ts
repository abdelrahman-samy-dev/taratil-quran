/**
 * What is synced between devices, and how two copies become one. Pure, so it
 * is unit-tested. Appearance, notifications and downloads stay per device.
 *
 * - Reading days (`log`) are joined day by day, so reading on the phone and on
 *   the laptop the same day both count.
 * - Counters and badges (`stats`) keep the larger count and every badge.
 * - The last mushaf page (`lastRead`) is the most recent one.
 * - Everything else is whole: the copy changed last wins.
 */
import type { DayLog, Stats } from '../../state/progress';

export const SYNC_KEYS = [
  'log',
  'lastRead',
  'bookmarks',
  'werd',
  'werd:khatma',
  'stats',
  'hifz',
  'hifz:next',
  'tasmee',
  'learn',
  'hadith:last',
  'seerah:last',
  'sahaba:last',
] as const;

export const SYNC_KEY_SET: ReadonlySet<string> = new Set(SYNC_KEYS);

/** The synced copy: values, and when each was last changed (ms; 0 = unknown). */
export interface SyncDoc {
  v: 1;
  data: Record<string, unknown>;
  mtimes: Record<string, number>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const union = <T>(a: T[], b: T[]): T[] => [...a, ...b.filter((x) => !a.includes(x))];

/** Days of history kept (the same as the app keeps). */
const LOG_DAYS = 400;

export function mergeLog(a: unknown, b: unknown): Record<string, DayLog> {
  const A = isObject(a) ? a : {};
  const B = isObject(b) ? b : {};
  const out: Record<string, DayLog> = {};
  for (const day of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = (isObject(A[day]) ? A[day] : {}) as Partial<DayLog>;
    const y = (isObject(B[day]) ? B[day] : {}) as Partial<DayLog>;
    const d: DayLog = {
      pages: union(nums(x.pages), nums(y.pages)),
      azkar: union(strs(x.azkar), strs(y.azkar)),
      listen: Math.max(Number(x.listen) || 0, Number(y.listen) || 0),
    };
    if (x.hifz || y.hifz) d.hifz = 1;
    out[day] = d;
  }
  const days = Object.keys(out).sort();
  for (const k of days.slice(0, Math.max(0, days.length - LOG_DAYS))) delete out[k];
  return out;
}

const COUNTERS = ['azkarTotal', 'tasbeehTotal', 'surahsListened', 'khatmas'] as const;

export function mergeStats(a: unknown, b: unknown): Stats {
  const A = (isObject(a) ? a : {}) as Partial<Stats>;
  const B = (isObject(b) ? b : {}) as Partial<Stats>;
  const out = { badges: union(strs(A.badges), strs(B.badges)) } as Stats;
  for (const k of COUNTERS) out[k] = Math.max(Number(A[k]) || 0, Number(B[k]) || 0);
  return out;
}

export function mergeLastRead(a: unknown, b: unknown): unknown {
  const at = (v: unknown) => (isObject(v) ? Number(v.at) || 0 : -1);
  return at(a) >= at(b) ? a : b;
}

const JOIN: Record<string, (a: unknown, b: unknown) => unknown> = {
  log: mergeLog,
  stats: mergeStats,
  lastRead: mergeLastRead,
};

/**
 * One copy from two. With equal times the remote copy wins, so a device that
 * just joined takes what the others already agreed on.
 */
export function mergeDocs(local: SyncDoc, remote: SyncDoc | null): SyncDoc {
  if (!remote) return { v: 1, data: { ...local.data }, mtimes: { ...local.mtimes } };
  const data: Record<string, unknown> = {};
  const mtimes: Record<string, number> = {};
  for (const k of SYNC_KEYS) {
    const inL = k in local.data;
    const inR = k in remote.data;
    if (!inL && !inR) continue;
    const lm = local.mtimes[k] ?? 0;
    const rm = remote.mtimes[k] ?? 0;
    if (!inR) {
      data[k] = local.data[k];
      mtimes[k] = lm;
    } else if (!inL) {
      data[k] = remote.data[k];
      mtimes[k] = rm;
    } else if (JOIN[k]) {
      data[k] = JOIN[k](local.data[k], remote.data[k]);
      mtimes[k] = Math.max(lm, rm);
    } else {
      const localWins = lm > rm;
      data[k] = localWins ? local.data[k] : remote.data[k];
      mtimes[k] = localWins ? lm : rm;
    }
  }
  return { v: 1, data, mtimes };
}

/** Same values for every key (times are not compared). */
export function sameData(a: SyncDoc, b: SyncDoc): boolean {
  const keys = new Set([...Object.keys(a.data), ...Object.keys(b.data)]);
  for (const k of keys) if (JSON.stringify(a.data[k]) !== JSON.stringify(b.data[k])) return false;
  return true;
}

/** Checks a decrypted copy before it is trusted. */
export function asDoc(v: unknown): SyncDoc | null {
  if (!isObject(v) || v.v !== 1 || !isObject(v.data) || !isObject(v.mtimes)) return null;
  const data: Record<string, unknown> = {};
  const mtimes: Record<string, number> = {};
  for (const k of SYNC_KEYS) {
    if (k in v.data) data[k] = v.data[k];
    const t = Number(v.mtimes[k]);
    if (Number.isFinite(t) && t > 0) mtimes[k] = t;
  }
  return { v: 1, data, mtimes };
}
