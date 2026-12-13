import { computed, effect, signal } from '@preact/signals';
import { persisted, read } from '../lib/storage';
import type { OtherRiwaya } from '../quran/data';

/** 'prayer' = dark from Maghrib until Fajr at the prayer location, light otherwise. */
export type Theme = 'prayer' | 'system' | 'light' | 'dark' | 'amoled';
export type Shape = 'rounded' | 'sharp' | 'minimal';
export type MushafTone = 'paper' | 'white' | 'sepia';
/** The narration the mushaf is read in: Hafs 'an 'Asim, or Warsh / Qalun 'an Nafi'. */
export type Riwaya = 'hafs' | OtherRiwaya;
/** The King Fahd Complex print the Hafs mushaf is shown in (src/quran/layout.ts). */
export type MushafEdition = '1421' | '1405';

export interface Prefs {
  theme: Theme;
  shape: Shape;
  /** UI text scale (0.85 – 1.3). */
  fontScale: number;
  /** Quran text scale in tafsir / player views (0.8 – 1.8). */
  quranScale: number;
  haptics: boolean;
  /** Play the next surah when one ends. */
  autoplay: boolean;
  /** Keep the screen awake while reading the mushaf or azkar. */
  keepAwake: boolean;
  /** mp3quran moshaf id of the selected recitation. */
  reciter: number;
  tafsir: string;
  mushafTone: MushafTone;
  /** Page dimming for night reading (0 – 0.6). */
  mushafDim: number;
  /** Show two pages side by side on wide screens. */
  mushafSpread: boolean;
  /** Colour the tajweed rules in the mushaf (QCF v4 colour fonts). */
  mushafTajweed: boolean;
  mushafRiwaya: Riwaya;
  /** The print of the Hafs mushaf; the tajweed colours exist for the 1421 print only. */
  mushafEdition: MushafEdition;
  /** The voice last chosen in each narration (for «استمع» in that narration's mushaf). */
  riwayaReaders: Partial<Record<Riwaya, number>>;
  hijriAdjust: number;
  hour12: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'prayer',
  shape: 'rounded',
  fontScale: 1,
  quranScale: 1,
  haptics: true,
  autoplay: true,
  keepAwake: true,
  reciter: 118, // محمود خليل الحصري — حفص عن عاصم مرتل (has verse timings)
  tafsir: 'ar.muyassar',
  mushafTone: 'paper',
  mushafDim: 0,
  mushafSpread: true,
  mushafTajweed: false,
  mushafRiwaya: 'hafs',
  mushafEdition: '1421',
  riwayaReaders: {},
  hijriAdjust: 0,
  hour12: true,
};

export const prefs = persisted<Prefs>('prefs', DEFAULT_PREFS);

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  prefs.value = { ...prefs.value, [key]: value };
}

const systemDark = signal(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
if (typeof matchMedia !== 'undefined') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => (systemDark.value = e.matches));
}

/** Last night/day answer for the 'prayer' theme; index.html reads the same cache before first paint. */
export interface NightCache {
  dark: boolean;
  /** Valid until the next prayer time (ms). */
  until: number;
}

const cached = read<NightCache | null>('night', null);

/** Set by features/prayer/night.ts; null = no usable location yet (follow the device). */
export const prayerNight = signal<boolean | null>(cached && Date.now() < cached.until ? cached.dark : null);

export const resolvedTheme = computed<'light' | 'dark' | 'amoled'>(() => {
  const t = prefs.value.theme;
  if (t === 'prayer') {
    const night = prayerNight.value;
    return (night ?? systemDark.value) ? 'dark' : 'light';
  }
  if (t === 'system') return systemDark.value ? 'dark' : 'light';
  return t;
});

const THEME_COLOR = { light: '#fffcf5', dark: '#1a1925', amoled: '#000000' } as const;

effect(() => {
  const root = document.documentElement;
  const theme = resolvedTheme.value;
  root.dataset.theme = theme;
  root.dataset.shape = prefs.value.shape;
  root.style.setProperty('--font-scale', String(prefs.value.fontScale));
  root.style.setProperty('--quran-scale', String(prefs.value.quranScale));
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLOR[theme]));
});
