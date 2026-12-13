/**
 * What to notify and when. Pure functions (no DOM, no network) shared by the
 * app and the push server in `push/`, so both agree on every time and text.
 *
 * Two clocks are involved:
 * - prayer times belong to the prayer location (its own time zone);
 * - daily reminders (salawat, hadith, Friday, occasions) follow the clock on
 *   the device, so «١٠ صباحًا» means ten in the morning where the user is.
 */
import { arNum } from '../../lib/arabic';
import { pickDaily } from '../hadith/pick';
import { hijriParts, occasionsFor, type Occasion } from '../home/occasions';
import {
  type Adjustments,
  type CalcSettings,
  type HighLatRule,
  type MethodKey,
  type SalahKey,
  type YMD,
  HIGH_LAT_RULES,
  METHODS,
  SALAH_KEYS,
  TIME_KEYS,
  ZERO_ADJUSTMENTS,
  addDaysYMD,
  computeDay,
  isValidDate,
  isValidTimeZone,
  prayerLabel,
  timeParts,
  weekdayOf,
  zonedYMD,
} from '../prayer/calc';

/** Hours between two «الصلاة على النبي ﷺ» reminders; 0 = off. */
export const SALAWAT_EVERY = [0, 1, 2, 3, 6] as const;
export type SalawatEvery = (typeof SALAWAT_EVERY)[number];

export const SALAWAT_TEXT = 'اللهم صلِّ وسلم وبارك على نبينا محمد';

/** Prayers the memorisation reminder can follow. */
export const HIFZ_AFTER = ['fajr', 'asr', 'maghrib', 'isha'] as const;
export type HifzAfter = (typeof HIFZ_AFTER)[number];
/** Minutes after the adhan for a reminder that follows a prayer. */
export const HIFZ_AFTER_MIN = 30;
/** When the memorisation reminder comes: after a prayer, or minutes after midnight on the device clock. */
export type HifzAt = HifzAfter | number;

export const HIFZ_TITLE = 'ورد الحفظ';
/** Body when the app sent no text. */
export const HIFZ_DEFAULT_TEXT = 'حان وقت حفظك اليوم ومراجعتك.';

export interface HifzReminder {
  at: HifzAt;
  /** The body, written by the app: today's portion. */
  text: string;
  /** Device day (YYYY-MM-DD) whose portion is already done: no reminder that day. */
  done: string;
}

/** Local times of the daily reminders, in minutes after midnight. */
export const AT = {
  occasion: 8 * 60,
  friday: 9 * 60 + 30,
  hadith: 10 * 60 + 15,
  salawatFrom: 9 * 60,
  salawatTo: 21 * 60,
} as const;

export interface NotifyPlace {
  lat: number;
  lon: number;
  tz: string;
  name: string;
}

export interface NotifyPrefs {
  v: 1;
  /** Time zone of the device. */
  tz: string;
  /** Prayer location and calculation, as on the prayer screen. */
  place: NotifyPlace;
  calc: CalcSettings;
  hijriAdjust: number;
  hour12: boolean;
  prayers: SalahKey[];
  salawat: SalawatEvery;
  hadith: boolean;
  friday: boolean;
  occasions: boolean;
  /** Daily memorisation reminder; null when off (or no plan). */
  hifz: HifzReminder | null;
}

export type NotifyKind = 'prayer' | 'salawat' | 'hadith' | 'friday' | 'occasion' | 'hifz';

export interface Due {
  /** When to show it (ms since epoch). */
  at: number;
  kind: NotifyKind;
  /** Unique per event, e.g. 'prayer:2026-12-10:dhuhr'. */
  id: string;
  title: string;
  body: string;
  /** Screen to open when tapped. */
  url: string;
  /** A newer notification with the same tag replaces the older one on the device. */
  tag: string;
  /** Seconds the push service may hold it while the device is offline. */
  ttl: number;
  /** Daily hadith: the server fills the body with this hadith's text. */
  hadith?: { book: string; number: number };
}

const MIN = 60_000;
const DAY = 86_400_000;

// ── Time-zone arithmetic ─────────────────────────────────────────────────────

const wallFmt = new Map<string, Intl.DateTimeFormat>();

/** How far `tz` is ahead of UTC at instant `t`, in ms. */
function tzOffset(tz: string, t: number): number {
  let f = wallFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    wallFmt.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(t))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return wall - Math.floor(t / 1000) * 1000;
}

/** The instant when the clock in `tz` shows `minutes` after midnight on `ymd`. */
export function zonedTime(ymd: YMD, minutes: number, tz: string): number {
  const wall = Date.UTC(ymd.y, ymd.m - 1, ymd.d, 0, minutes);
  let t = wall - tzOffset(tz, wall);
  t = wall - tzOffset(tz, t); // second pass settles days that change offset (DST)
  return t;
}

/** A Date at local noon of `ymd` in whatever zone this code runs in (for date-only helpers). */
function localNoon(ymd: YMD): Date {
  return new Date(ymd.y, ymd.m - 1, ymd.d, 12);
}

/** YYYY-MM-DD of a calendar day (the app's day keys). */
export function ymdKey(ymd: YMD): string {
  return `${ymd.y}-${String(ymd.m).padStart(2, '0')}-${String(ymd.d).padStart(2, '0')}`;
}

// ── Prefs from the app (untrusted on the server) ─────────────────────────────

function normalizeHifz(raw: unknown): HifzReminder | null {
  if (!raw || typeof raw !== 'object') return null;
  const h = raw as Record<string, unknown>;
  let at: HifzAt;
  if ((HIFZ_AFTER as readonly unknown[]).includes(h.at)) at = h.at as HifzAfter;
  else if (typeof h.at === 'number' && Number.isInteger(h.at) && h.at >= 0 && h.at < 24 * 60) at = h.at;
  else return null;
  const text = typeof h.text === 'string' ? h.text.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  const done = typeof h.done === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.done) ? h.done : '';
  return { at, text, done };
}

const clampInt = (v: unknown, min: number, max: number, dflt = 0) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : dflt;
  return Math.max(min, Math.min(max, n));
};

/** Validates and completes prefs sent by the app; null if the place is unusable. */
export function normalizePrefs(raw: unknown): NotifyPrefs | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const pl = (r.place ?? {}) as Record<string, unknown>;
  const lat = Number(pl.lat);
  const lon = Number(pl.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const placeTz = typeof pl.tz === 'string' && isValidTimeZone(pl.tz) ? pl.tz : null;
  if (!placeTz) return null;
  const place: NotifyPlace = {
    lat,
    lon,
    tz: placeTz,
    name: typeof pl.name === 'string' ? pl.name.trim().slice(0, 60) : '',
  };

  const c = (r.calc ?? {}) as Record<string, unknown>;
  const adj = (c.adjustments ?? {}) as Record<string, unknown>;
  const adjustments: Adjustments = { ...ZERO_ADJUSTMENTS };
  for (const k of TIME_KEYS) adjustments[k] = clampInt(adj[k], -60, 60);
  const calc: CalcSettings = {
    method: METHODS.some((m) => m.key === c.method) ? (c.method as MethodKey) : 'MuslimWorldLeague',
    madhab: c.madhab === 'hanafi' ? 'hanafi' : 'shafi',
    highLatRule: HIGH_LAT_RULES.some((h) => h.key === c.highLatRule) ? (c.highLatRule as HighLatRule | 'auto') : 'auto',
    adjustments,
  };

  const prayers = Array.isArray(r.prayers) ? SALAH_KEYS.filter((k) => (r.prayers as unknown[]).includes(k)) : [];
  const salawat = (SALAWAT_EVERY as readonly number[]).includes(r.salawat as number) ? (r.salawat as SalawatEvery) : 0;

  return {
    v: 1,
    tz: typeof r.tz === 'string' && isValidTimeZone(r.tz) ? r.tz : place.tz,
    place,
    calc,
    hijriAdjust: clampInt(r.hijriAdjust, -2, 2),
    hour12: r.hour12 !== false,
    prayers,
    salawat,
    hadith: r.hadith === true,
    friday: r.friday === true,
    occasions: r.occasions === true,
    hifz: normalizeHifz(r.hifz),
  };
}

export function anyEnabled(p: NotifyPrefs): boolean {
  return p.prayers.length > 0 || p.salawat > 0 || p.hadith || p.friday || p.occasions || !!p.hifz;
}

// ── Events ───────────────────────────────────────────────────────────────────

function prayerEvents(p: NotifyPrefs, ymd: YMD): Due[] {
  if (!p.prayers.length) return [];
  const day = computeDay(p.place, p.calc, ymd, false);
  const out: Due[] = [];
  for (const key of p.prayers) {
    const t = day.times[key];
    if (!isValidDate(t)) continue;
    const { time, period } = timeParts(t, p.place.tz, p.hour12);
    const where = p.place.name ? ` بتوقيت ${p.place.name}` : '';
    out.push({
      at: t.getTime(),
      kind: 'prayer',
      id: `prayer:${ymd.y}-${ymd.m}-${ymd.d}:${key}`,
      title: `حان الآن وقت صلاة ${prayerLabel(key, day.friday)}`,
      body: `${time}${period ? ` ${period}` : ''}${where}`,
      url: '/prayer',
      tag: 'prayer',
      ttl: 30 * 60,
    });
  }
  return out;
}

/** The occasion worth a notification on this day: only on the day it begins. */
export function occasionToNotify(ymd: YMD, hijriAdjust: number): Occasion | undefined {
  const date = localNoon(ymd);
  const h = hijriParts(date, hijriAdjust);
  if (!h) return undefined;
  return occasionsFor(date, hijriAdjust).find((o) => {
    switch (o.id) {
      case 'friday':
        return false; // its own reminder
      case 'ramadan':
        return h.d === 1 || h.d === 21; // the month, then the last ten
      case 'eid-fitr':
      case 'dhulhijjah':
      case 'month':
        return h.d === 1;
      case 'eid-adha':
        return h.d === 10;
      case 'ramadan-soon':
        return o.title === 'رمضان غدًا';
      default:
        return true; // arafah, new-year
    }
  });
}

function dailyEvents(p: NotifyPrefs, ymd: YMD): Due[] {
  const out: Due[] = [];
  const day = `${ymd.y}-${ymd.m}-${ymd.d}`;

  if (p.salawat > 0) {
    for (let m = AT.salawatFrom; m <= AT.salawatTo; m += p.salawat * 60) {
      out.push({
        at: zonedTime(ymd, m, p.tz),
        kind: 'salawat',
        id: `salawat:${day}:${m}`,
        title: 'الصلاة على النبي ﷺ',
        body: SALAWAT_TEXT,
        url: '/tasbeeh',
        tag: 'salawat',
        ttl: 60 * 60,
      });
    }
  }

  if (p.hadith) {
    const pick = pickDaily(localNoon(ymd));
    out.push({
      at: zonedTime(ymd, AT.hadith, p.tz),
      kind: 'hadith',
      id: `hadith:${day}`,
      title: 'حديث اليوم',
      body: `${pick.bookName}، الحديث ${arNum(pick.number)}`,
      url: `/hadith/${pick.book}?n=${pick.number}`,
      tag: 'hadith',
      ttl: 12 * 60 * 60,
      hadith: { book: pick.book, number: pick.number },
    });
  }

  if (p.friday && weekdayOf(ymd) === 5) {
    out.push({
      at: zonedTime(ymd, AT.friday, p.tz),
      kind: 'friday',
      id: `friday:${day}`,
      title: 'يوم الجمعة',
      body: 'اقرأ سورة الكهف، وأكثر من الصلاة على النبي ﷺ.',
      url: '/mushaf/293',
      tag: 'friday',
      ttl: 6 * 60 * 60,
    });
  }

  if (p.occasions) {
    const o = occasionToNotify(ymd, p.hijriAdjust);
    if (o) {
      out.push({
        at: zonedTime(ymd, AT.occasion, p.tz),
        kind: 'occasion',
        id: `occasion:${day}:${o.id}`,
        title: o.title,
        body: o.text,
        url: o.links[0]?.href ?? '/',
        tag: 'occasion',
        ttl: 12 * 60 * 60,
      });
    }
  }
  return out;
}

/**
 * The memorisation reminder of one day: after a prayer (`placeDay`, prayer
 * city) or at a time on the device clock (`deviceDay`). None on the day the
 * app says the portion is done.
 */
function hifzEvent(p: NotifyPrefs, deviceDay: YMD, placeDay: YMD): Due[] {
  const h = p.hifz;
  if (!h) return [];
  let at: number;
  if (typeof h.at === 'number') at = zonedTime(deviceDay, h.at, p.tz);
  else {
    const t = computeDay(p.place, p.calc, placeDay, false).times[h.at];
    if (!isValidDate(t)) return [];
    at = t.getTime() + HIFZ_AFTER_MIN * MIN;
  }
  const day = ymdKey(zonedYMD(new Date(at), p.tz));
  if (day === h.done) return [];
  return [
    {
      at,
      kind: 'hifz',
      id: `hifz:${day}`,
      title: HIFZ_TITLE,
      body: h.text || HIFZ_DEFAULT_TEXT,
      url: '/werd',
      tag: 'hifz',
      ttl: 6 * 60 * 60,
    },
  ];
}

/** Every event on the calendar days around `t` (from `before` days back to `after` days ahead). */
function eventsAround(p: NotifyPrefs, t: number, before: number, after: number): Due[] {
  const out: Due[] = [];
  const now = new Date(t);
  const placeDay = zonedYMD(now, p.place.tz);
  const deviceDay = zonedYMD(now, p.tz);
  for (let i = -before; i <= after; i++) {
    out.push(...prayerEvents(p, addDaysYMD(placeDay, i)));
    out.push(...dailyEvents(p, addDaysYMD(deviceDay, i)));
    out.push(...hifzEvent(p, addDaysYMD(deviceDay, i), addDaysYMD(placeDay, i)));
  }
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

/** Events with `from < at <= to`, oldest first (the window should be under a day). */
export function eventsBetween(p: NotifyPrefs, from: number, to: number): Due[] {
  if (!anyEnabled(p) || to <= from) return [];
  const days = Math.ceil((to - from) / DAY);
  return eventsAround(p, to, days + 1, 1).filter((e) => e.at > from && e.at <= to);
}

/** The next event after `t`, looking up to `horizonDays` ahead; null if none. */
export function nextEvent(p: NotifyPrefs, t: number, horizonDays = 8): Due | null {
  if (!anyEnabled(p)) return null;
  return eventsAround(p, t, 1, horizonDays).find((e) => e.at > t) ?? null;
}

/** When the next event after `t` happens; null if none within `horizonDays`. */
export function nextAfter(p: NotifyPrefs, t: number, horizonDays = 8): number | null {
  return nextEvent(p, t, horizonDays)?.at ?? null;
}

/**
 * What to send for one subscriber whose window (from, now] has passed:
 * nothing older than `staleMin` minutes, and only the newest of each kind
 * (no burst of three salawat after an outage).
 */
export function dueNow(p: NotifyPrefs, from: number, now: number, staleMin = 30): Due[] {
  const fresh = eventsBetween(p, Math.max(from, now - DAY + MIN), now).filter((e) => now - e.at <= staleMin * MIN);
  const latest = new Map<NotifyKind, Due>();
  for (const e of fresh) latest.set(e.kind, e);
  return [...latest.values()].sort((a, b) => a.at - b.at);
}
