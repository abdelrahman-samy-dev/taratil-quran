/**
 * The user's notification choices (stored on the device) and the prefs the
 * push server needs to work out every time. Import-safe: no network here.
 */
import { persisted } from '../../lib/storage';
import { prefs } from '../../state/prefs';
import { type SalahKey, SALAH_KEYS, deviceTimeZone } from '../prayer/calc';
import { calcSettings, prayerLocation } from '../prayer/prayer-state';
import { hifzNextLabel, hifzPlan, reminderOf } from '../werd/hifz';
import type { HifzAt, NotifyPrefs, SalawatEvery } from './schedule';

export interface NotifyChoices {
  /** Push notifications are switched on (subscription held by the server). */
  on: boolean;
  prayers: SalahKey[];
  salawat: SalawatEvery;
  hadith: boolean;
  friday: boolean;
  occasions: boolean;
  /** Daily memorisation reminder (needs a plan); null when off. */
  hifz: HifzAt | null;
}

export const DEFAULT_CHOICES: NotifyChoices = {
  on: false,
  prayers: [...SALAH_KEYS],
  salawat: 3,
  hadith: true,
  friday: true,
  occasions: true,
  hifz: null,
};

export const notifyChoices = persisted<NotifyChoices>('notify', DEFAULT_CHOICES);

export function setChoice<K extends keyof NotifyChoices>(key: K, value: NotifyChoices[K]): void {
  notifyChoices.value = { ...notifyChoices.value, [key]: value };
}

/** Prayer push notifications are on, so the in-app reminder should stay quiet. */
export function pushCoversPrayers(): boolean {
  const c = notifyChoices.value;
  return c.on && c.prayers.length > 0;
}

/** Everything the server needs, built from the same settings the screens use. */
export function buildPrefs(): NotifyPrefs {
  const c = notifyChoices.value;
  const loc = prayerLocation.value;
  return {
    v: 1,
    tz: deviceTimeZone(),
    place: { lat: loc.lat, lon: loc.lon, tz: loc.tz, name: loc.name },
    calc: calcSettings.value,
    hijriAdjust: prefs.value.hijriAdjust,
    hour12: prefs.value.hour12,
    prayers: SALAH_KEYS.filter((k) => c.prayers.includes(k)),
    salawat: c.salawat,
    hadith: c.hadith,
    friday: c.friday,
    occasions: c.occasions,
    hifz: c.hifz != null && hifzPlan.value ? { at: c.hifz, ...reminderOf(hifzPlan.value, hifzNextLabel.value) } : null,
  };
}
