import type { PrayerKey } from '../../features/prayer/calc';

/** The sky over the skyline follows the prayer day, not the clock. */
export type SkyPhase = 'night' | 'dawn' | 'morning' | 'noon' | 'golden' | 'sunset' | 'dusk';

export interface SkyColors {
  top: string;
  mid: string;
  bottom: string;
  far: string;
  mid2: string;
  near: string;
  water: string;
  glow: string;
  /** Text over the sky: light text on dark skies. */
  light: boolean;
  stars: number;
  body: 'sun' | 'moon' | 'none';
  /** Sun/moon position in the 400×300 scene. */
  bx: number;
  by: number;
  windows: boolean;
}

export const SKY: Record<SkyPhase, SkyColors> = {
  night: {
    top: '#0c0d2a', mid: '#171a45', bottom: '#2a2d63', far: '#22264f', mid2: '#14163a', near: '#0b0c24',
    water: '#101236', glow: '#f0c46a', light: true, stars: 1, body: 'moon', bx: 118, by: 66, windows: true,
  },
  dawn: {
    top: '#1b2152', mid: '#5d5284', bottom: '#eba57c', far: '#4b4574', mid2: '#2b2950', near: '#1b1936',
    water: '#3a355f', glow: '#f6c58a', light: true, stars: 0.35, body: 'none', bx: 90, by: 236, windows: true,
  },
  morning: {
    top: '#9dbbe6', mid: '#cfdbef', bottom: '#f7e8c6', far: '#b5bfdb', mid2: '#6c79a8', near: '#2c386c',
    water: '#8fa3cf', glow: '#f7c55a', light: false, stars: 0, body: 'sun', bx: 92, by: 92, windows: false,
  },
  noon: {
    top: '#86a9de', mid: '#bccfee', bottom: '#f4e4bd', far: '#aab6d6', mid2: '#5f6c9e', near: '#26326a',
    water: '#7f96c8', glow: '#f9cf6b', light: false, stars: 0, body: 'sun', bx: 205, by: 58, windows: false,
  },
  golden: {
    top: '#7e89c4', mid: '#d9b9b4', bottom: '#f3c987', far: '#c49c8a', mid2: '#7f5f72', near: '#34263f',
    water: '#b88d84', glow: '#f6b955', light: false, stars: 0, body: 'sun', bx: 318, by: 132, windows: false,
  },
  sunset: {
    top: '#28275f', mid: '#a84a6a', bottom: '#f18c4c', far: '#77405f', mid2: '#3a2446', near: '#1d1430',
    water: '#5a2f4f', glow: '#ffb26b', light: true, stars: 0.15, body: 'sun', bx: 316, by: 214, windows: true,
  },
  dusk: {
    top: '#121436', mid: '#352f63', bottom: '#7a5784', far: '#3b315e', mid2: '#1d1a3e', near: '#100f28',
    water: '#221f45', glow: '#f0c46a', light: true, stars: 0.7, body: 'moon', bx: 96, by: 70, windows: true,
  },
};

/**
 * Map the *next* prayer to the current part of the day.
 * `minsLeft` lets the last 40 minutes before Maghrib turn to sunset colours.
 */
export function skyPhase(next: PrayerKey, minsLeft: number): SkyPhase {
  switch (next) {
    case 'fajr':
      return 'night';
    case 'sunrise':
      return 'dawn';
    case 'dhuhr':
      return 'morning';
    case 'asr':
      return 'noon';
    case 'maghrib':
      return minsLeft <= 40 ? 'sunset' : 'golden';
    case 'isha':
      return 'dusk';
  }
}

export function greetingFor(phase: SkyPhase): string {
  if (phase === 'dawn' || phase === 'morning') return 'صباح الخير';
  if (phase === 'noon' || phase === 'golden') return 'طاب يومك';
  return 'مساء الخير';
}
