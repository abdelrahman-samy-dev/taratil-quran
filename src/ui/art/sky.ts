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
    top: '#6aaeea', mid: '#b3d9f6', bottom: '#fff0cf', far: '#a3c4ea', mid2: '#4b70b6', near: '#1b2a63',
    water: '#5f98da', glow: '#ffc23f', light: false, stars: 0, body: 'sun', bx: 92, by: 92, windows: false,
  },
  noon: {
    top: '#5fa5e8', mid: '#a6d2f6', bottom: '#fbeac2', far: '#98bce8', mid2: '#4467ad', near: '#18265a',
    water: '#5590d6', glow: '#ffd25a', light: false, stars: 0, body: 'sun', bx: 205, by: 58, windows: false,
  },
  golden: {
    top: '#97ade6', mid: '#f2c1a2', bottom: '#ffd68f', far: '#e0a88e', mid2: '#a2566b', near: '#3b1f40',
    water: '#e9a57c', glow: '#ffb444', light: false, stars: 0, body: 'sun', bx: 318, by: 132, windows: false,
  },
  sunset: {
    top: '#24215e', mid: '#b4476b', bottom: '#ff8f45', far: '#7e3d62', mid2: '#3d2148', near: '#1b112e',
    water: '#63304f', glow: '#ffb26b', light: true, stars: 0.15, body: 'sun', bx: 316, by: 214, windows: true,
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
