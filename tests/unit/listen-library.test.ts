import { beforeEach, describe, expect, it } from 'vitest';
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  groupDownloads,
  movePlaylistItem,
  playlists,
  pushRecent,
  recent,
  removeFromPlaylist,
  renamePlaylist,
  shuffled,
  surahOfUrl,
  type DownloadEntry,
} from '../../src/audio/library';
import type { Recitation } from '../../src/audio/reciters';

const rec = (id: number, reciterId: number, name: string, server: string): Recitation => ({
  id,
  reciterId,
  name,
  style: 'حفص عن عاصم - مرتل',
  server,
  surahs: new Set(Array.from({ length: 114 }, (_, i) => i + 1)),
  timed: false,
  search: name,
});

const MINSHAWI = rec(112, 112, 'محمد صديق المنشاوي', 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/');
const HUSARY = rec(118, 118, 'محمود خليل الحصري', 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/');
const file = (r: Recitation, s: number) => `${r.server}${String(s).padStart(3, '0')}.mp3`;

describe('downloads grouped by recitation', () => {
  const list: DownloadEntry[] = [
    // Made before «تلاواتي»: no recitation id, matched by the server address.
    { url: file(HUSARY, 114), title: 'سورة الناس - محمود خليل الحصري', size: 100, at: 10 },
    { url: file(HUSARY, 78), title: 'سورة النبأ - محمود خليل الحصري', size: 300, at: 20 },
    { url: file(MINSHAWI, 18), title: 'x', size: 50, at: 30, rec: 112, surah: 18, name: MINSHAWI.name },
    { url: file(MINSHAWI, 1), title: 'x', size: 25, at: 5, rec: 112, surah: 1, name: MINSHAWI.name },
    { url: 'https://example.com/not-a-surah.mp3', title: 'x', size: 1, at: 1 },
  ];

  it('reads the surah from an mp3quran file name', () => {
    expect(surahOfUrl(file(HUSARY, 7))).toBe(7);
    expect(surahOfUrl('https://x/115.mp3')).toBe(0);
    expect(surahOfUrl('https://x/a.mp3')).toBe(0);
  });

  it('puts each voice in one group, newest group first, surahs in mushaf order', () => {
    const g = groupDownloads(list, [MINSHAWI, HUSARY]);
    expect(g.map((x) => x.name)).toEqual([MINSHAWI.name, HUSARY.name]);
    expect(g[0].items.map((i) => i.surah)).toEqual([1, 18]);
    expect(g[0].size).toBe(75);
    expect(g[1]).toMatchObject({ rec: 118, reciterId: 118, size: 400 });
    expect(g[1].items.map((i) => i.surah)).toEqual([78, 114]);
  });

  it('still lists old downloads by name before the reciters list loads', () => {
    const g = groupDownloads(list, []);
    const husary = g.find((x) => x.name === HUSARY.name)!;
    expect(husary.rec).toBe(0);
    expect(husary.items).toHaveLength(2);
    expect(g.find((x) => x.name === MINSHAWI.name)?.rec).toBe(112);
  });
});

describe('playlists', () => {
  beforeEach(() => {
    playlists.value = [];
  });

  it('creates, renames and deletes a list', () => {
    const p = createPlaylist('  قبل النوم ', [{ rec: 112, surah: 67 }]);
    expect(p.name).toBe('قبل النوم');
    expect(createPlaylist('   ').name).toBe('قائمة جديدة');
    renamePlaylist(p.id, 'الملك والسجدة');
    renamePlaylist(p.id, '  ');
    expect(playlists.value.find((x) => x.id === p.id)?.name).toBe('الملك والسجدة');
    deletePlaylist(p.id);
    expect(playlists.value.map((x) => x.id)).not.toContain(p.id);
  });

  it('adds a surah once per voice, and the same surah in another voice', () => {
    const p = createPlaylist('مختارات');
    expect(addToPlaylist(p.id, { rec: 112, surah: 18 })).toBe(true);
    expect(addToPlaylist(p.id, { rec: 112, surah: 18 })).toBe(false);
    expect(addToPlaylist(p.id, { rec: 118, surah: 18 })).toBe(true);
    expect(addToPlaylist('missing', { rec: 118, surah: 1 })).toBe(false);
    expect(playlists.value[0].items).toEqual([
      { rec: 112, surah: 18 },
      { rec: 118, surah: 18 },
    ]);
  });

  it('moves and removes items', () => {
    const p = createPlaylist('x', [1, 2, 3].map((surah) => ({ rec: 1, surah })));
    movePlaylistItem(p.id, 2, 0);
    expect(playlists.value[0].items.map((i) => i.surah)).toEqual([3, 1, 2]);
    movePlaylistItem(p.id, 0, -1);
    movePlaylistItem(p.id, 2, 3);
    expect(playlists.value[0].items.map((i) => i.surah)).toEqual([3, 1, 2]);
    removeFromPlaylist(p.id, 1);
    expect(playlists.value[0].items.map((i) => i.surah)).toEqual([3, 2]);
  });
});

describe('recently played', () => {
  it('keeps the latest twelve, newest first, without repeats', () => {
    recent.value = [];
    for (let s = 1; s <= 14; s++) pushRecent({ rec: 1, surah: s });
    pushRecent({ rec: 1, surah: 5 });
    expect(recent.value).toHaveLength(12);
    expect(recent.value[0].surah).toBe(5);
    expect(recent.value.filter((r) => r.surah === 5)).toHaveLength(1);
    expect(recent.value.map((r) => r.surah)).not.toContain(1);
  });
});

it('shuffles without losing or adding items', () => {
  const a = Array.from({ length: 30 }, (_, i) => i);
  const b = shuffled(a);
  expect(b).not.toBe(a);
  expect([...b].sort((x, y) => x - y)).toEqual(a);
});
