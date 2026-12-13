import { describe, expect, it } from 'vitest';
import { pickDaily } from '../../src/features/hadith/pick';
import { hijriParts } from '../../src/features/home/occasions';
import {
  type NotifyPrefs,
  HIFZ_DEFAULT_TEXT,
  SALAWAT_TEXT,
  dueNow,
  eventsBetween,
  nextAfter,
  normalizePrefs,
  occasionToNotify,
  zonedTime,
} from '../../src/features/notify/schedule';
import { ZERO_ADJUSTMENTS, computeDay } from '../../src/features/prayer/calc';
import { reminderOf, type HifzPlan } from '../../src/features/werd/hifz';

const H = 3_600_000;
const DAY = 24 * H;

function prefs(over: Partial<NotifyPrefs> = {}): NotifyPrefs {
  return {
    v: 1,
    tz: 'Africa/Cairo',
    place: { lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo', name: 'القاهرة' },
    calc: { method: 'Egyptian', madhab: 'shafi', highLatRule: 'auto', adjustments: { ...ZERO_ADJUSTMENTS } },
    hijriAdjust: 0,
    hour12: true,
    prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
    salawat: 2,
    hadith: true,
    friday: true,
    occasions: true,
    hifz: null,
    ...over,
  };
}

/** Midnight → midnight of a day in Cairo (UTC+2 in December). */
const cairoDay = (y: number, m: number, d: number): [number, number] => {
  const start = Date.UTC(y, m - 1, d) - 2 * H;
  return [start, start + DAY];
};

describe('zonedTime', () => {
  it('turns a wall clock time into the right instant', () => {
    expect(zonedTime({ y: 2026, m: 12, d: 10 }, 10 * 60, 'Africa/Cairo')).toBe(Date.UTC(2026, 11, 10, 8));
    expect(zonedTime({ y: 2026, m: 12, d: 10 }, 10 * 60, 'Europe/Berlin')).toBe(Date.UTC(2026, 11, 10, 9));
    expect(zonedTime({ y: 2026, m: 7, d: 1 }, 10 * 60, 'America/New_York')).toBe(Date.UTC(2026, 6, 1, 14));
    expect(zonedTime({ y: 2026, m: 12, d: 10 }, 9 * 60 + 30, 'Asia/Kolkata')).toBe(Date.UTC(2026, 11, 10, 4));
  });

  it('handles the day the clocks change', () => {
    // Berlin moves to summer time at 02:00 on 29 March 2026.
    expect(zonedTime({ y: 2026, m: 3, d: 29 }, 9 * 60, 'Europe/Berlin')).toBe(Date.UTC(2026, 2, 29, 7));
    expect(zonedTime({ y: 2026, m: 3, d: 28 }, 9 * 60, 'Europe/Berlin')).toBe(Date.UTC(2026, 2, 28, 8));
  });
});

describe('a day of notifications', () => {
  it('Thursday 1 Rajab in Cairo: five prayers, salawat every two hours, hadith and the new month', () => {
    const [from, to] = cairoDay(2026, 12, 10);
    const list = eventsBetween(prefs(), from, to);
    const kinds = (k: string) => list.filter((e) => e.kind === k);

    expect(kinds('prayer').map((e) => e.title)).toEqual([
      'حان الآن وقت صلاة الفجر',
      'حان الآن وقت صلاة الظهر',
      'حان الآن وقت صلاة العصر',
      'حان الآن وقت صلاة المغرب',
      'حان الآن وقت صلاة العشاء',
    ]);
    expect(kinds('prayer')[0].body).toContain('بتوقيت القاهرة');

    const salawat = kinds('salawat');
    expect(salawat).toHaveLength(7); // 9, 11, 13, 15, 17, 19, 21
    expect(salawat[0].at).toBe(Date.UTC(2026, 11, 10, 7));
    expect(salawat.at(-1)!.at).toBe(Date.UTC(2026, 11, 10, 19));
    expect(salawat[0].body).toBe(SALAWAT_TEXT);

    const [occasion] = kinds('occasion');
    expect(occasion.title).toBe('أهلًا بشهر رجب');
    expect(occasion.at).toBe(Date.UTC(2026, 11, 10, 6));

    const [hadith] = kinds('hadith');
    const pick = pickDaily(new Date(2026, 11, 10, 12));
    expect(hadith.hadith).toEqual({ book: pick.book, number: pick.number });
    expect(hadith.url).toBe(`/hadith/${pick.book}?n=${pick.number}`);

    expect(kinds('friday')).toHaveLength(0);
    // Sorted, and every id unique.
    expect(list.map((e) => e.at)).toEqual([...list.map((e) => e.at)].sort((a, b) => a - b));
    expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
  });

  it('Friday: the Jumuah prayer name and the Friday reminder', () => {
    const [from, to] = cairoDay(2026, 12, 11);
    const list = eventsBetween(prefs(), from, to);
    expect(list.some((e) => e.title === 'حان الآن وقت صلاة الجمعة')).toBe(true);
    const friday = list.find((e) => e.kind === 'friday')!;
    expect(friday.at).toBe(Date.UTC(2026, 11, 11, 7, 30));
    expect(friday.url).toBe('/mushaf/293');
    // 2 Rajab: no new-month notification the second day.
    expect(list.some((e) => e.kind === 'occasion')).toBe(false);
  });

  it('salawat frequency', () => {
    const [from, to] = cairoDay(2026, 12, 10);
    const count = (salawat: NotifyPrefs['salawat']) =>
      eventsBetween(prefs({ salawat }), from, to).filter((e) => e.kind === 'salawat').length;
    expect(count(0)).toBe(0);
    expect(count(1)).toBe(13);
    expect(count(3)).toBe(5);
    expect(count(6)).toBe(3);
  });

  it('daily reminders follow the device clock, prayers follow the prayer city', () => {
    const p = prefs({ tz: 'Europe/Berlin', prayers: ['dhuhr'], hadith: false, occasions: false, friday: false, salawat: 6 });
    const list = eventsBetween(p, Date.UTC(2026, 11, 10), Date.UTC(2026, 11, 11));
    const salawat = list.filter((e) => e.kind === 'salawat');
    expect(salawat[0].at).toBe(Date.UTC(2026, 11, 10, 8)); // 09:00 in Berlin
    const dhuhr = list.find((e) => e.kind === 'prayer')!;
    // Cairo's Dhuhr is just before noon there (≈ 09:50 UTC).
    expect(dhuhr.at).toBeGreaterThan(Date.UTC(2026, 11, 10, 9, 30));
    expect(dhuhr.at).toBeLessThan(Date.UTC(2026, 11, 10, 10, 10));
  });
});

describe('nextAfter', () => {
  it('finds the next event', () => {
    // 07:00 in Cairo on 1 Rajab: next is the occasion at 08:00.
    expect(nextAfter(prefs(), Date.UTC(2026, 11, 10, 5))).toBe(Date.UTC(2026, 11, 10, 6));
  });

  it('is null when everything is off', () => {
    expect(nextAfter(prefs({ prayers: [], salawat: 0, hadith: false, friday: false, occasions: false }), Date.now())).toBeNull();
  });

  it('only Friday: next Friday morning', () => {
    const p = prefs({ prayers: [], salawat: 0, hadith: false, occasions: false });
    expect(nextAfter(p, Date.UTC(2026, 11, 12))).toBe(Date.UTC(2026, 11, 18, 7, 30));
  });

  it('after Isha the next is tomorrow', () => {
    const p = prefs({ salawat: 0, hadith: false, occasions: false, friday: false, prayers: ['fajr'] });
    const t = nextAfter(p, Date.UTC(2026, 11, 10, 20))!;
    expect(t).toBeGreaterThan(Date.UTC(2026, 11, 11, 2));
    expect(t).toBeLessThan(Date.UTC(2026, 11, 11, 4));
  });
});

describe('dueNow', () => {
  it('sends only the newest of each kind and drops stale ones', () => {
    const p = prefs({ prayers: [], hadith: false, occasions: false, friday: false, salawat: 1 });
    // Worker was down from 08:30 to 11:05 Cairo: three salawat passed, only 11:00 is sent.
    const due = dueNow(p, Date.UTC(2026, 11, 10, 6, 30), Date.UTC(2026, 11, 10, 9, 5));
    expect(due).toHaveLength(1);
    expect(due[0].at).toBe(Date.UTC(2026, 11, 10, 9));
    // Forty minutes late: too old to send.
    expect(dueNow(p, Date.UTC(2026, 11, 10, 8, 30), Date.UTC(2026, 11, 10, 9, 40))).toHaveLength(0);
  });
});

describe('occasionToNotify', () => {
  const find = (m: number, d: number) => {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += DAY) {
      const date = new Date(t);
      const ymd = { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
      const h = hijriParts(new Date(ymd.y, ymd.m - 1, ymd.d, 12));
      if (h?.m === m && h.d === d) return ymd;
    }
    throw new Error('no such day');
  };

  it('Ramadan on its first day and at the last ten only', () => {
    expect(occasionToNotify(find(9, 1), 0)?.id).toBe('ramadan');
    expect(occasionToNotify(find(9, 2), 0)).toBeUndefined();
    expect(occasionToNotify(find(9, 21), 0)?.text).toContain('العشر الأواخر');
  });

  it('the Eids, Arafah and the eve of Ramadan', () => {
    expect(occasionToNotify(find(10, 1), 0)?.id).toBe('eid-fitr');
    expect(occasionToNotify(find(10, 2), 0)).toBeUndefined();
    expect(occasionToNotify(find(12, 9), 0)?.id).toBe('arafah');
    expect(occasionToNotify(find(12, 10), 0)?.id).toBe('eid-adha');
    expect(occasionToNotify(find(12, 11), 0)).toBeUndefined();
    const eve = find(9, 1);
    const before = new Date(Date.UTC(eve.y, eve.m - 1, eve.d) - DAY);
    expect(occasionToNotify({ y: before.getUTCFullYear(), m: before.getUTCMonth() + 1, d: before.getUTCDate() }, 0)?.title).toBe('رمضان غدًا');
  });
});

describe('normalizePrefs', () => {
  it('accepts what the app sends', () => {
    const p = prefs();
    expect(normalizePrefs(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('rejects a broken place', () => {
    expect(normalizePrefs({ ...prefs(), place: { lat: 200, lon: 0, tz: 'Africa/Cairo', name: '' } })).toBeNull();
    expect(normalizePrefs({ ...prefs(), place: { lat: 30, lon: 31, tz: 'Mars/Base', name: '' } })).toBeNull();
    expect(normalizePrefs(null)).toBeNull();
  });

  it('cleans every field', () => {
    const p = normalizePrefs({
      tz: 'Nowhere',
      place: { lat: 30, lon: 31, tz: 'Africa/Cairo', name: 'x'.repeat(200) },
      calc: { method: 'Bogus', madhab: 'x', highLatRule: 'x', adjustments: { fajr: 500, isha: -3.4 } },
      hijriAdjust: 9,
      prayers: ['isha', 'sunrise', 'fajr', 'fajr', 'evil'],
      salawat: 5,
      hadith: 'yes',
      friday: true,
    })!;
    expect(p.tz).toBe('Africa/Cairo');
    expect(p.place.name).toHaveLength(60);
    expect(p.calc).toEqual({
      method: 'MuslimWorldLeague',
      madhab: 'shafi',
      highLatRule: 'auto',
      adjustments: { ...ZERO_ADJUSTMENTS, fajr: 60, isha: -3 },
    });
    expect(p.hijriAdjust).toBe(2);
    expect(p.prayers).toEqual(['fajr', 'isha']);
    expect(p.salawat).toBe(0);
    expect(p.hadith).toBe(false);
    expect(p.friday).toBe(true);
    expect(p.occasions).toBe(false);
  });
});

describe('تذكير الحفظ', () => {
  const only = (hifz: NotifyPrefs['hifz']) =>
    prefs({ prayers: [], salawat: 0, hadith: false, friday: false, occasions: false, hifz });

  it('comes at a set hour on the device clock, with the portion in the body', () => {
    const [from, to] = cairoDay(2026, 12, 13);
    const list = eventsBetween(only({ at: 21 * 60, text: 'الحفظ الجديد اليوم: الناس، الفلق.', done: '' }), from, to);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      kind: 'hifz',
      id: 'hifz:2026-12-13',
      at: Date.UTC(2026, 11, 13, 19), // 21:00 in Cairo
      title: 'ورد الحفظ',
      body: 'الحفظ الجديد اليوم: الناس، الفلق.',
      url: '/werd',
      tag: 'hifz',
    });
  });

  it('after a prayer: half an hour after its adhan in the prayer city', () => {
    const [from, to] = cairoDay(2026, 12, 13);
    const [e] = eventsBetween(only({ at: 'fajr', text: '', done: '' }), from, to);
    const fajr = computeDay(prefs().place, prefs().calc, { y: 2026, m: 12, d: 13 }, false).times.fajr.getTime();
    expect(e.at).toBe(fajr + 30 * 60_000);
    expect(e.body).toBe(HIFZ_DEFAULT_TEXT);
  });

  it('skips the day whose portion is already done', () => {
    const [from] = cairoDay(2026, 12, 13);
    const list = eventsBetween(only({ at: 'isha', text: 'x', done: '2026-12-13' }), from, from + 3 * DAY);
    expect(list.map((e) => e.id)).toEqual(['hifz:2026-12-14', 'hifz:2026-12-15']);
  });

  it('counts as switched on, and the next event finds it', () => {
    const p = only({ at: 8 * 60, text: '', done: '' });
    const [from] = cairoDay(2026, 12, 13);
    expect(nextAfter(p, from)).toBe(Date.UTC(2026, 11, 13, 6));
    expect(nextAfter(only(null), from)).toBeNull();
  });

  it('the server keeps only a valid reminder', () => {
    const base = JSON.parse(JSON.stringify(prefs()));
    const clean = (hifz: unknown) => normalizePrefs({ ...base, hifz })!.hifz;
    expect(clean(undefined)).toBeNull();
    expect(clean({ at: 'dhuhr', text: '', done: '' })).toBeNull();
    expect(clean({ at: 1440, text: '', done: '' })).toBeNull();
    expect(clean({ at: 7.5, text: '', done: '' })).toBeNull();
    expect(clean({ at: 'maghrib', text: '  a\n b  ', done: '13-12-2026' })).toEqual({ at: 'maghrib', text: 'a b', done: '' });
    expect(clean({ at: 0, text: 'x'.repeat(400), done: '2026-12-13' })).toEqual({ at: 0, text: 'x'.repeat(160), done: '2026-12-13' });
  });

  it('the app writes the portion and the day it was memorised', () => {
    const plan: HifzPlan = {
      start: '2026-12-10',
      first: 114,
      last: 78,
      daily: 7.5,
      review: 30,
      pos: 11,
      rev: 0,
      days: { '2026-12-10': { n: [0, 11] }, '2026-12-12': { q: 1 } },
    };
    expect(reminderOf(plan, 'الإخلاص، المسد')).toEqual({ text: 'الحفظ الجديد اليوم: الإخلاص، المسد.', done: '2026-12-10' });
    expect(reminderOf({ ...plan, days: {} }, '')).toEqual({ text: '', done: '' });
    // Complete: a review reminder, quiet on the last review day.
    const done = reminderOf({ ...plan, first: 114, last: 114, pos: 6 }, '');
    expect(done).toEqual({ text: 'أتممت خطة الحفظ، فراجع اليوم ما حفظته ليبقى ثابتًا.', done: '2026-12-12' });
  });
});
