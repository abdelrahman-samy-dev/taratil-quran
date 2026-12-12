import { signal } from '@preact/signals';
import { normalizeArabic } from '../lib/arabic';
import { fetchJSON } from '../lib/net';
import { persisted } from '../lib/storage';
import type { OtherRiwaya } from '../quran/data';
import { prefs, type Riwaya } from '../state/prefs';

const API = 'https://www.mp3quran.net/api/v3';

/** One playable recitation = a reciter + a moshaf (riwaya / style). */
export interface Recitation {
  /** mp3quran moshaf id (also the `read` id of the verse-timing API). */
  id: number;
  reciterId: number;
  name: string;
  /** e.g. "حفص عن عاصم - مرتل" */
  style: string;
  server: string;
  surahs: Set<number>;
  /** Exact per-verse timings are available. */
  timed: boolean;
  search: string;
}

interface ApiReciter {
  id: number;
  name: string;
  moshaf: { id: number; name: string; server: string; surah_list: string }[];
}

export const recitations = signal<Recitation[]>([]);
export const recitationsError = signal(false);
export const favoriteReciters = persisted<number[]>('reciters:fav', []);

let loading: Promise<Recitation[]> | null = null;

export function loadRecitations(): Promise<Recitation[]> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const [{ reciters }, timed] = await Promise.all([
        fetchJSON<{ reciters: ApiReciter[] }>(`${API}/reciters?language=ar`),
        fetchJSON<{ id: number }[]>(`${API}/ayat_timing/reads`).catch(() => [] as { id: number }[]),
      ]);
      const timedIds = new Set(timed.map((r) => r.id));
      const list: Recitation[] = [];
      for (const r of reciters) {
        for (const m of r.moshaf) {
          const server = m.server.endsWith('/') ? m.server : `${m.server}/`;
          list.push({
            id: m.id,
            reciterId: r.id,
            name: r.name.trim(),
            style: m.name.trim(),
            server: server.replace(/^http:/, 'https:'),
            surahs: new Set(m.surah_list.split(',').map(Number).filter(Boolean)),
            timed: timedIds.has(m.id),
            search: normalizeArabic(`${r.name} ${m.name}`),
          });
        }
      }
      list.sort((a, b) => a.name.localeCompare(b.name, 'ar') || a.style.localeCompare(b.style, 'ar'));
      recitations.value = list;
      recitationsError.value = false;
      return list;
    } catch (err) {
      loading = null;
      recitationsError.value = true;
      throw err;
    }
  })();
  return loading;
}

/**
 * The narration a recording follows, when it is one whose mushaf the app shows: its
 * name starts with the narrator. Mixed or other paths (`البزي وقنبل`, Warsh by way of
 * al-Asbahani, al-Duri from al-Kisa'i) return null: no ayah follow for those.
 */
const RIWAYA_PREFIX: [OtherRiwaya | 'hafs', string][] = [
  ['hafs', 'حفص عن عاصم'],
  ['qalun', 'قالون عن نافع'],
  ['warsh', 'ورش عن نافع'],
  ['bazzi', 'البزي عن ابن كثير'],
  ['duri', 'الدوري عن أبي عمرو'],
  ['susi', 'السوسي عن أبي عمرو'],
  ['shubah', 'شعبة عن عاصم'],
];

export function recitationRiwaya(r: Pick<Recitation, 'style'>): OtherRiwaya | 'hafs' | null {
  const s = r.style.replace(/\s+/g, ' ').replace(/^برواية /, '').trim();
  if (s.includes('الأصبهاني')) return null;
  return RIWAYA_PREFIX.find(([, p]) => s.startsWith(p))?.[0] ?? null;
}

export function findRecitation(id: number): Recitation | undefined {
  return recitations.value.find((r) => r.id === id);
}

export function surahUrl(r: Recitation, surah: number): string {
  return `${r.server}${String(surah).padStart(3, '0')}.mp3`;
}

/**
 * Default voice per narration: a recording with exact ayah timings that match the
 * edition's count in every surah (checked against mp3quran on 2026-12-12).
 */
export const RIWAYA_READERS: Record<Riwaya, number> = {
  hafs: 118, // محمود خليل الحصري
  qalun: 270, // الحصري
  warsh: 120, // الحصري
  bazzi: 296, // عكاشة كميني
  duri: 269, // الحصري
  susi: 65, // عبدالرشيد صوفي
  shubah: 305, // علي الحذيفي
};

/** The voice to play a narration in: the one chosen last for it, else its default. */
export function readerFor(riwaya: Riwaya): number {
  const saved = prefs.value.riwayaReaders[riwaya];
  const r = saved != null ? findRecitation(saved) : undefined;
  if (r && recitationRiwaya(r) === riwaya) return r.id;
  const cur = findRecitation(prefs.value.reciter);
  if (cur && recitationRiwaya(cur) === riwaya) return cur.id;
  return RIWAYA_READERS[riwaya];
}

/** Choose the main voice, and remember it for its narration. */
export function setReciter(r: Recitation): void {
  const riwaya = recitationRiwaya(r);
  prefs.value = {
    ...prefs.value,
    reciter: r.id,
    ...(riwaya && { riwayaReaders: { ...prefs.value.riwayaReaders, [riwaya]: r.id } }),
  };
}

export function toggleFavorite(id: number): void {
  const f = favoriteReciters.value;
  favoriteReciters.value = f.includes(id) ? f.filter((x) => x !== id) : [id, ...f];
}

/** Short style label: "مرتل" / "مجود" + riwaya when it isn't Hafs. */
export function styleLabel(r: Pick<Recitation, 'style'>): string {
  return r.style.replace('حفص عن عاصم - ', '').replace('المصحف ', '');
}
