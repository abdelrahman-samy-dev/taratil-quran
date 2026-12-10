/**
 * The 'prayer' theme: dark from Maghrib until Fajr, light from Fajr until Maghrib,
 * at the prayer page's location. Re-checks at each prayer time and when the app comes back.
 */
import { effect } from '@preact/signals';
import { remove, write } from '../../lib/storage';
import { type NightCache, prayerNight, prefs } from '../../state/prefs';
import { deviceTimeZone } from './calc';
import { DEFAULT_LOCATION, nextPrayerNow, savedLocation } from './prayer-state';

let timer = 0;
let started = false;

/** Night = the next prayer is Isha or Fajr, i.e. Maghrib has come and Fajr has not. */
function update(): void {
  window.clearTimeout(timer);
  if (prefs.value.theme !== 'prayer') return;
  // Before a place is chosen the app shows Cairo; only trust it on a device that is in Cairo's zone.
  if (!savedLocation.value && deviceTimeZone() !== DEFAULT_LOCATION.tz) {
    prayerNight.value = null;
    remove('night');
    return;
  }
  const next = nextPrayerNow(new Date());
  const dark = next.key === 'isha' || next.key === 'fajr';
  const until = next.time.getTime();
  prayerNight.value = dark;
  write('night', { dark, until } satisfies NightCache);
  const wait = Math.min(Math.max(until - Date.now() + 1000, 1000), 30 * 60_000);
  timer = window.setTimeout(update, wait);
}

export function startPrayerNight(): void {
  if (started) return;
  started = true;
  // Runs again when the theme, the place or the calculation settings change.
  effect(update);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
}
