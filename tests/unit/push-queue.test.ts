import { describe, expect, it } from 'vitest';
import { type NotifyPrefs } from '../../src/features/notify/schedule';
import { ZERO_ADJUSTMENTS } from '../../src/features/prayer/calc';
import HADITH from '../../push/src/hadith.json';
import { HORIZON, STALE, eventsToQueue, nextHorizon, pickSends } from '../../push/src/queue';

const prefs: NotifyPrefs = {
  v: 1,
  tz: 'Africa/Cairo',
  place: { lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo', name: 'القاهرة' },
  calc: { method: 'Egyptian', madhab: 'shafi', highLatRule: 'auto', adjustments: { ...ZERO_ADJUSTMENTS } },
  hijriAdjust: 0,
  hour12: true,
  prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
  salawat: 3,
  hadith: true,
  friday: true,
  occasions: true,
  hifz: null,
};

describe('queue', () => {
  it('queues three days, with the daily hadith text filled in', () => {
    const now = Date.UTC(2026, 11, 9, 20); // Wednesday 22:00 in Cairo
    const list = eventsToQueue(prefs, now, now + HORIZON);
    // 3 days × (5 prayers + 5 salawat + 1 hadith) + Friday + 1 Rajab
    expect(list).toHaveLength(3 * 11 + 2);
    expect(list.every((e) => e.at > now && e.at <= now + HORIZON)).toBe(true);
    const hadith = list.filter((e) => e.kind === 'hadith').map((e) => JSON.parse(e.payload));
    for (const h of hadith) {
      const [, book, n] = /^\/hadith\/(\w+)\?n=(\d+)$/.exec(h.url)!;
      expect(h.body).toBe((HADITH as Record<string, Record<string, string>>)[book][n]);
    }
    const rajab = list.find((e) => e.kind === 'occasion')!;
    expect(JSON.parse(rajab.payload).title).toBe('أهلًا بشهر رجب');
    // Every payload fits a push message easily.
    expect(Math.max(...list.map((e) => new TextEncoder().encode(e.payload).length))).toBeLessThan(1500);
  });

  it('queues the memorisation reminder alone, skipping the day already done', () => {
    const now = Date.UTC(2026, 11, 13, 2); // 04:00 in Cairo, before Fajr
    const only = {
      ...prefs,
      prayers: [],
      salawat: 0 as const,
      hadith: false,
      friday: false,
      occasions: false,
      hifz: { at: 'fajr' as const, text: 'الحفظ الجديد اليوم: الناس، الفلق.', done: '2026-12-13' },
    };
    const list = eventsToQueue(only, now, now + HORIZON);
    expect(list.map((e) => e.kind)).toEqual(['hifz', 'hifz']); // the 14th and 15th; the 13th is done
    const msg = JSON.parse(list[0].payload);
    expect(msg).toMatchObject({ title: 'ورد الحفظ', body: 'الحفظ الجديد اليوم: الناس، الفلق.', url: '/werd', tag: 'hifz' });
    // Without the done day, the 13th is there too.
    expect(eventsToQueue({ ...only, hifz: { ...only.hifz, done: '' } }, now, now + HORIZON)).toHaveLength(3);
    expect(nextHorizon(only, now)).toBe(now + HORIZON);
  });

  it('nothing on: nothing queued, and the queue is not looked at for a year', () => {
    const off = { ...prefs, prayers: [], salawat: 0 as const, hadith: false, friday: false, occasions: false };
    expect(eventsToQueue(off, 0, HORIZON)).toEqual([]);
    expect(nextHorizon(off, 0)).toBeGreaterThan(300 * 86_400_000);
  });
});

describe('pickSends', () => {
  const now = 1_000_000_000_000;
  it('drops stale and future rows, keeps the newest per subscriber and kind', () => {
    const rows = [
      { sub_id: 'a', at: now - 3 * 60_000, kind: 'salawat' },
      { sub_id: 'a', at: now - 60_000, kind: 'salawat' },
      { sub_id: 'a', at: now - 60_000, kind: 'prayer' },
      { sub_id: 'b', at: now - 2 * 60_000, kind: 'salawat' },
      { sub_id: 'b', at: now - STALE - 1, kind: 'prayer' },
      { sub_id: 'c', at: now + 60_000, kind: 'prayer' },
    ];
    expect(pickSends(rows, now)).toEqual([
      { sub_id: 'b', at: now - 2 * 60_000, kind: 'salawat' },
      { sub_id: 'a', at: now - 60_000, kind: 'salawat' },
      { sub_id: 'a', at: now - 60_000, kind: 'prayer' },
    ]);
  });
});
