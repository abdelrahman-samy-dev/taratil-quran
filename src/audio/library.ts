/**
 * «تلاواتي»: the learner's own listening library — playlists, recently played
 * surahs, and the downloads grouped by recitation. Pure state, no audio: the
 * player and the pages read it.
 */
import { persisted } from '../lib/storage';
import type { Recitation } from './reciters';

/** One surah in one voice: the unit of a playlist and of the play queue. */
export interface QueueItem {
  /** mp3quran moshaf id (see Recitation.id). */
  rec: number;
  surah: number;
}

export interface Playlist {
  id: string;
  name: string;
  items: QueueItem[];
  at: number;
}

export const playlists = persisted<Playlist[]>('playlists', []);
export const recent = persisted<(QueueItem & { at: number })[]>('listen:recent', []);

const RECENT_MAX = 12;
export const sameItem = (a: QueueItem, b: QueueItem) => a.rec === b.rec && a.surah === b.surah;

export function pushRecent(item: QueueItem): void {
  const rest = recent.value.filter((r) => !sameItem(r, item));
  recent.value = [{ rec: item.rec, surah: item.surah, at: Date.now() }, ...rest].slice(0, RECENT_MAX);
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function createPlaylist(name: string, items: QueueItem[] = []): Playlist {
  const p: Playlist = { id: newId(), name: name.trim() || 'قائمة جديدة', items, at: Date.now() };
  playlists.value = [p, ...playlists.value];
  return p;
}

function update(id: string, fn: (p: Playlist) => Playlist): void {
  playlists.value = playlists.value.map((p) => (p.id === id ? fn(p) : p));
}

export function renamePlaylist(id: string, name: string): void {
  if (name.trim()) update(id, (p) => ({ ...p, name: name.trim() }));
}

export function deletePlaylist(id: string): void {
  playlists.value = playlists.value.filter((p) => p.id !== id);
}

/** Adds the surah at the end; false when the list already has it in this voice. */
export function addToPlaylist(id: string, item: QueueItem): boolean {
  const p = playlists.value.find((x) => x.id === id);
  if (!p || p.items.some((x) => sameItem(x, item))) return false;
  update(id, (x) => ({ ...x, items: [...x.items, { rec: item.rec, surah: item.surah }], at: Date.now() }));
  return true;
}

export function removeFromPlaylist(id: string, index: number): void {
  update(id, (p) => ({ ...p, items: p.items.filter((_, i) => i !== index) }));
}

export function movePlaylistItem(id: string, from: number, to: number): void {
  update(id, (p) => {
    if (to < 0 || to >= p.items.length || from === to) return p;
    const items = [...p.items];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    return { ...p, items };
  });
}

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Downloads, grouped by recitation ─────────────────────────────────────

export interface DownloadEntry {
  url: string;
  title: string;
  size: number;
  at: number;
  /** Set for downloads made since «تلاواتي»; older ones are matched by their address. */
  rec?: number;
  surah?: number;
  name?: string;
  style?: string;
}

export interface DownloadGroup {
  /** Recitation id, or 0 when the recitation is unknown (list not loaded yet). */
  rec: number;
  reciterId: number;
  name: string;
  style: string;
  items: { surah: number; url: string; size: number }[];
  size: number;
  /** Latest download in the group. */
  at: number;
}

/** Surah number from an mp3quran file name (…/018.mp3), 0 when it doesn't look like one. */
export function surahOfUrl(url: string): number {
  const m = /\/(\d{3})\.mp3$/i.exec(url);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 114 ? n : 0;
}

/**
 * Downloads per recitation, newest group first, surahs in mushaf order. Entries
 * made before the metadata existed are matched to a recitation by server address.
 */
export function groupDownloads(list: DownloadEntry[], recs: Recitation[]): DownloadGroup[] {
  const byServer = new Map(recs.map((r) => [r.server, r]));
  const byId = new Map(recs.map((r) => [r.id, r]));
  const groups = new Map<string, DownloadGroup>();
  for (const d of list) {
    const surah = d.surah ?? surahOfUrl(d.url);
    if (!surah) continue;
    const server = d.url.slice(0, d.url.lastIndexOf('/') + 1);
    const r = (d.rec != null ? byId.get(d.rec) : undefined) ?? byServer.get(server);
    const key = r ? `r${r.id}` : d.rec != null ? `r${d.rec}` : server;
    let g = groups.get(key);
    if (!g) {
      g = {
        rec: r?.id ?? d.rec ?? 0,
        reciterId: r?.reciterId ?? 0,
        name: r?.name ?? d.name ?? d.title.split(' - ').slice(1).join(' - ') ?? '',
        style: r?.style ?? d.style ?? '',
        items: [],
        size: 0,
        at: 0,
      };
      groups.set(key, g);
    }
    if (g.items.some((x) => x.surah === surah)) continue;
    g.items.push({ surah, url: d.url, size: d.size });
    g.size += d.size;
    g.at = Math.max(g.at, d.at);
  }
  const out = [...groups.values()];
  for (const g of out) g.items.sort((a, b) => a.surah - b.surah);
  return out.sort((a, b) => b.at - a.at);
}
