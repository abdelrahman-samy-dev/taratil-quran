/**
 * The one audio engine for the app: surah recitations (with verse timings) and
 * live radio. UI components only read the signals and call the actions below.
 */
import { batch, computed, effect, signal } from '@preact/signals';
import { persisted } from '../lib/storage';
import { chapter, type OtherRiwaya, riwayaIndex } from '../quran/data';
import { addListenSeconds, bumpStat } from '../state/progress';
import { prefs, type Riwaya } from '../state/prefs';
import { toast } from '../ui/toast';
import { pushRecent, type QueueItem } from './library';
import { downloadState } from './offline';
import { findRecitation, loadRecitations, readerFor, recitationRiwaya, recitations, setReciter, surahUrl, type Recitation } from './reciters';
import { estimatedTimings, exactTimings, verseAt, type VerseTimings } from './timing';

export interface SurahTrack {
  kind: 'surah';
  surah: number;
  recitation: Recitation;
  url: string;
  /**
   * The narration the recording follows; verse numbers (timings, currentAyah) are in its
   * count. null: a narration without a mushaf in the app, so no verse follow.
   */
  riwaya: OtherRiwaya | 'hafs' | null;
}
export interface RadioStation {
  id: string;
  name: string;
  urls: string[];
}
export interface RadioTrack extends RadioStation {
  kind: 'radio';
}
export type Track = SurahTrack | RadioTrack;
export type Status = 'idle' | 'loading' | 'playing' | 'paused' | 'error';
export type RepeatMode = 'off' | 'surah' | 'ayah';

const audio = typeof Audio !== 'undefined' ? new Audio() : ({} as HTMLAudioElement);
audio.preload = 'metadata';

export const track = signal<Track | null>(null);
export const status = signal<Status>('idle');
export const time = signal(0);
export const duration = signal(0);
export const buffered = signal(0);
export const rate = persisted<number>('player:rate', 1);
export const repeat = signal<RepeatMode>('off');
/** Hifz: repeat one ayah `left` more times. */
export const ayahLoop = signal<{ ayah: number; left: number; total: number } | null>(null);
export const timings = signal<VerseTimings | null>(null);
export const sleepAt = signal<number | null>(null);
export const sleepEndOfSurah = signal(false);
export const errorText = signal('');
export const lastSession = persisted<null | { surah: number; recitation: number; time: number; at: number }>(
  'player:last',
  null,
);
export const fullPlayerOpen = signal(false);
/**
 * A list being played (a playlist, «كل المحمّل», one reciter's downloads): each
 * item keeps its own voice. Kept across reloads so «تابع الاستماع» continues it.
 */
export const queue = persisted<{ title: string; items: QueueItem[]; index: number } | null>('player:queue', null);

export const isPlaying = computed(() => status.value === 'playing' || status.value === 'loading');
export const isRadio = computed(() => track.value?.kind === 'radio');

/** 1-based ayah being recited now (0 = intro / unknown). */
export const currentAyah = computed(() => {
  const t = timings.value;
  if (!t || track.value?.kind !== 'surah') return 0;
  return verseAt(t, time.value) + 1;
});

let pendingSeek: number | null = null;
let loadToken = 0;
let retried = false;

// ── Surahs ────────────────────────────────────────────────────────────────

/** Bumped only when the playing track really changes; guards async timing loads. */
let trackToken = 0;

/**
 * Plays a surah. Resolves true when that surah is now the track (false if the
 * reciter has no recording of it or the list couldn't load).
 */
export async function playSurah(
  surah: number,
  opts: {
    ayah?: number;
    recitationId?: number;
    /** Play in the voice chosen for this narration (`ayah` is in its count). */
    riwaya?: Riwaya;
    at?: number;
    autoplay?: boolean;
    queued?: boolean;
  } = {},
): Promise<boolean> {
  // Any other surah started from outside the list ends the list; the same surah
  // (another voice, another ayah, resuming) keeps it.
  const q = queue.value;
  if (q && !opts.queued && q.items[q.index]?.surah !== surah) queue.value = null;
  const token = ++loadToken;
  // Keep audio.play() inside the user's tap when we can (iOS): only wait for the
  // reciter list when it isn't loaded yet.
  if (!recitations.value.length) {
    const prev = status.value;
    status.value = 'loading';
    try {
      await loadRecitations();
    } catch {
      if (token !== loadToken) return false;
      status.value = 'error';
      errorText.value = 'تعذر تحميل قائمة القراء. تأكد من الاتصال بالإنترنت.';
      return false;
    }
    if (token !== loadToken) return false;
    status.value = prev;
  }
  const id = opts.recitationId ?? (opts.riwaya ? readerFor(opts.riwaya) : prefs.value.reciter);
  const rec = findRecitation(id) ?? findRecitation(118);
  if (!rec) {
    status.value = 'error';
    return false;
  }
  if (!rec.surahs.has(surah)) {
    toast(`${rec.name} لم يسجّل سورة ${chapter(surah).ar} في هذه الرواية`);
    return false;
  }
  const url = surahUrl(rec, surah);
  if (!reachable(url)) {
    toast(`سورة ${chapter(surah).ar} بصوت ${rec.name} غير محمّلة، والجهاز غير متصل بالإنترنت`);
    return false;
  }
  const tt = ++trackToken;
  status.value = 'loading';
  errorText.value = '';
  pushRecent({ rec: rec.id, surah });
  retried = false;
  batch(() => {
    track.value = { kind: 'surah', surah, recitation: rec, url, riwaya: recitationRiwaya(rec) };
    timings.value = null;
    time.value = opts.at ?? 0;
    duration.value = 0;
    ayahLoop.value = null;
    if (repeat.value === 'ayah') repeat.value = 'off';
  });
  pendingSeek = opts.at ?? null;
  audio.src = url;
  audio.playbackRate = rate.value;
  updateMediaSession();
  void loadTimings(rec, surah, tt, opts.ayah);
  if (opts.autoplay === false) {
    status.value = 'paused';
    audio.load();
    return true;
  }
  await startPlayback();
  return true;
}

async function loadTimings(rec: Recitation, surah: number, token: number, startAyah?: number) {
  const riwaya = recitationRiwaya(rec);
  if (!riwaya) return;
  // Another narration: its own verse count and lengths (from the mushaf data we ship).
  const ix = riwaya === 'hafs' ? null : await riwayaIndex(riwaya).catch(() => null);
  if (token !== trackToken || (riwaya !== 'hafs' && !ix)) return;
  const count = ix ? ix.c[surah - 1] : chapter(surah).verses;
  let t = rec.timed ? await exactTimings(rec.id, surah, count) : null;
  if (token !== trackToken) return;
  if (!t) {
    const dur = await waitForDuration();
    if (token !== trackToken || !dur) return;
    t = await estimatedTimings(surah, dur, ix?.w[surah - 1]);
    if (token !== trackToken) return;
  }
  timings.value = t;
  if (startAyah && startAyah > 1) seekToAyah(startAyah);
}

function waitForDuration(): Promise<number> {
  if (Number.isFinite(audio.duration) && audio.duration > 0) return Promise.resolve(audio.duration);
  return new Promise((resolve) => {
    const done = () => {
      audio.removeEventListener('loadedmetadata', done);
      audio.removeEventListener('error', fail);
      resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const fail = () => {
      audio.removeEventListener('loadedmetadata', done);
      resolve(0);
    };
    audio.addEventListener('loadedmetadata', done);
    audio.addEventListener('error', fail, { once: true });
  });
}

async function startPlayback() {
  try {
    await audio.play();
  } catch (err) {
    if ((err as DOMException).name === 'NotAllowedError') status.value = 'paused';
    else if ((err as DOMException).name !== 'AbortError') status.value = 'error';
  }
}

export function seekToAyah(ayah: number): void {
  const t = timings.value;
  if (!t || ayah < 1 || ayah > t.starts.length) return;
  seek(t.starts[ayah - 1]);
}

/** Repeat one ayah of `surah` `times` times (Infinity = until stopped). */
export function loopAyah(ayah: number, times: number, surah?: number): void {
  const t = track.value;
  if (t?.kind !== 'surah' || (surah != null && t.surah !== surah)) return;
  repeat.value = 'ayah';
  ayahLoop.value = { ayah, left: times, total: times };
  seekToAyah(ayah);
  if (audio.paused) void startPlayback();
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Offline, only downloaded files can play. */
const reachable = (url: string) => !offline() || downloadState.value[url] === 'done';

function itemUrl(it: QueueItem): string | null {
  const r = findRecitation(it.rec);
  return r && r.surahs.has(it.surah) ? surahUrl(r, it.surah) : null;
}

/** Plays a list from `start`; each item in its own voice. */
export function playQueue(items: QueueItem[], title: string, start = 0): void {
  if (!items.length) return;
  queue.value = { title, items, index: Math.min(Math.max(start, 0), items.length - 1) };
  void playQueueAt(queue.value.index);
}

function playQueueAt(index: number): Promise<boolean> {
  const q = queue.value;
  if (!q || !q.items[index]) return Promise.resolve(false);
  queue.value = { ...q, index };
  const it = q.items[index];
  return playSurah(it.surah, { recitationId: it.rec, queued: true });
}

/** The next playable step (list item, or surah in the same voice) in `dir`. */
function step(dir: 1 | -1): (() => void) | null {
  const t = track.value;
  if (t?.kind !== 'surah') return null;
  const q = queue.value;
  if (q) {
    for (let i = q.index + dir; i >= 0 && i < q.items.length; i += dir) {
      const url = itemUrl(q.items[i]);
      if (url && reachable(url)) return () => void playQueueAt(i);
    }
    return null;
  }
  const rec = t.recitation;
  for (let s = t.surah + dir; s >= 1 && s <= 114; s += dir) {
    if (rec.surahs.has(s) && reachable(surahUrl(rec, s))) return () => void playSurah(s, { recitationId: rec.id });
  }
  return null;
}

export function next(): void {
  const go = step(1);
  if (go) return go();
  toast(queue.value ? 'انتهت القائمة' : offline() ? 'لا توجد بعدها سورة محمّلة بهذا الصوت' : 'هذه آخر سورة');
}

export function prev(): void {
  const t = track.value;
  if (t?.kind !== 'surah') return;
  if (audio.currentTime > 4) return seek(0);
  const go = step(-1);
  if (go) go();
  else seek(0);
}

/** Switch reciter, keeping the surah (and roughly the ayah) the user is on. */
export function changeRecitation(id: number): void {
  const t = track.value;
  const r = findRecitation(id);
  if (r) setReciter(r);
  else prefs.value = { ...prefs.value, reciter: id };
  if (t?.kind === 'surah') void playSurah(t.surah, { recitationId: id, ayah: currentAyah.value || undefined });
}

// ── Radio ─────────────────────────────────────────────────────────────────

let radioTimer: ReturnType<typeof setTimeout> | undefined;

export function playRadio(station: RadioStation): void {
  const token = ++loadToken;
  ++trackToken;
  batch(() => {
    track.value = { kind: 'radio', ...station };
    timings.value = null;
    status.value = 'loading';
    errorText.value = '';
    time.value = 0;
    duration.value = 0;
    repeat.value = 'off';
    ayahLoop.value = null;
  });
  updateMediaSession();
  const tryUrl = (i: number) => {
    if (token !== loadToken) return;
    clearTimeout(radioTimer);
    if (i >= station.urls.length) {
      status.value = 'error';
      errorText.value = 'الإذاعة لا تستجيب الآن. جرّب إذاعة أخرى.';
      return;
    }
    audio.src = station.urls[i];
    audio.playbackRate = 1;
    const onFail = () => {
      audio.removeEventListener('playing', onOk);
      tryUrl(i + 1);
    };
    const onOk = () => {
      clearTimeout(radioTimer);
      audio.removeEventListener('error', onFail);
    };
    audio.addEventListener('error', onFail, { once: true });
    audio.addEventListener('playing', onOk, { once: true });
    radioTimer = setTimeout(() => {
      if (token === loadToken && status.value === 'loading') onFail();
    }, 12_000);
    audio.play().catch((err: DOMException) => {
      if (err.name === 'NotAllowedError') {
        clearTimeout(radioTimer);
        status.value = 'paused';
      }
    });
  };
  tryUrl(0);
}

// ── Transport ─────────────────────────────────────────────────────────────

export function toggle(): void {
  if (!track.value) return;
  if (audio.paused) {
    if (status.value === 'error' && track.value.kind === 'radio') return playRadio(track.value);
    if (status.value === 'error' && track.value.kind === 'surah') {
      return void playSurah(track.value.surah, { recitationId: track.value.recitation.id, at: audio.currentTime });
    }
    void startPlayback();
  } else audio.pause();
}

export function pause(): void {
  audio.pause();
}

export function stop(): void {
  ++loadToken;
  ++trackToken;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  batch(() => {
    track.value = null;
    status.value = 'idle';
    timings.value = null;
    time.value = 0;
    duration.value = 0;
    fullPlayerOpen.value = false;
  });
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

export function seek(sec: number): void {
  if (track.value?.kind === 'radio') return;
  const d = audio.duration;
  const target = Math.max(0, Number.isFinite(d) ? Math.min(sec, d - 0.25) : sec);
  if (audio.readyState < 1) {
    pendingSeek = target;
  } else {
    audio.currentTime = target;
  }
  time.value = target;
}

export function skip(delta: number): void {
  seek(audio.currentTime + delta);
}

export function setRate(r: number): void {
  rate.value = r;
  if (track.value?.kind === 'surah') audio.playbackRate = r;
}

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function cycleRepeat(): void {
  const order: RepeatMode[] = ['off', 'surah'];
  const i = order.indexOf(repeat.value);
  repeat.value = order[(i + 1) % order.length];
  ayahLoop.value = null;
}

// ── Sleep timer ───────────────────────────────────────────────────────────

let sleepTimer: ReturnType<typeof setTimeout> | undefined;

export function setSleep(minutes: number | 'end' | null): void {
  clearTimeout(sleepTimer);
  sleepEndOfSurah.value = minutes === 'end';
  if (typeof minutes === 'number' && minutes > 0) {
    sleepAt.value = Date.now() + minutes * 60_000;
    sleepTimer = setTimeout(fadeOutAndPause, minutes * 60_000);
  } else {
    sleepAt.value = null;
  }
}

function fadeOutAndPause() {
  sleepAt.value = null;
  const start = audio.volume;
  let step = 0;
  const id = setInterval(() => {
    step++;
    audio.volume = Math.max(0, start * (1 - step / 20));
    if (step >= 20) {
      clearInterval(id);
      audio.pause();
      audio.volume = start;
    }
  }, 200);
}

// ── Element events ────────────────────────────────────────────────────────

let listenAcc = 0;
let lastTick = 0;

function flushListen() {
  if (listenAcc >= 1) {
    addListenSeconds(Math.round(listenAcc));
    listenAcc = 0;
  }
}

function saveSession() {
  const t = track.value;
  if (t?.kind !== 'surah') return;
  lastSession.value = { surah: t.surah, recitation: t.recitation.id, time: audio.currentTime, at: Date.now() };
}

// 'timeupdate' fires only ~4×/s; tick faster while playing so the verse highlight is crisp.
let ticker: ReturnType<typeof setInterval> | undefined;
function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!audio.paused) time.value = audio.currentTime;
  }, 100);
}
function stopTicker() {
  clearInterval(ticker);
  ticker = undefined;
}

if (typeof window !== 'undefined') {
  audio.addEventListener('playing', () => {
    status.value = 'playing';
    lastTick = audio.currentTime;
    if (track.value?.kind === 'surah') startTicker();
  });
  audio.addEventListener('pause', () => {
    stopTicker();
    if (status.value !== 'error' && track.value) status.value = 'paused';
    flushListen();
    saveSession();
  });
  audio.addEventListener('waiting', () => {
    if (!audio.paused) status.value = 'loading';
  });
  audio.addEventListener('loadedmetadata', () => {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0;
    audio.playbackRate = track.value?.kind === 'surah' ? rate.value : 1;
    if (pendingSeek != null) {
      audio.currentTime = pendingSeek;
      pendingSeek = null;
    }
    updatePositionState();
  });
  audio.addEventListener('progress', () => {
    try {
      const b = audio.buffered;
      buffered.value = b.length ? b.end(b.length - 1) : 0;
    } catch {
      /* ignore */
    }
  });
  audio.addEventListener('timeupdate', () => {
    const now = audio.currentTime;
    time.value = now;
    if (track.value?.kind !== 'surah') return;
    const delta = now - lastTick;
    if (!audio.paused && delta > 0 && delta < 2) {
      listenAcc += delta / (audio.playbackRate || 1);
      if (listenAcc >= 30) flushListen();
    }
    lastTick = now;
    // Hifz ayah loop
    const loop = ayahLoop.value;
    const t = timings.value;
    if (repeat.value === 'ayah' && loop && t) {
      const end = t.ends[loop.ayah - 1];
      if (now >= end - 0.15) {
        if (loop.left > 1) {
          ayahLoop.value = { ...loop, left: loop.left - 1 };
          audio.currentTime = t.starts[loop.ayah - 1];
        } else {
          ayahLoop.value = null;
          repeat.value = 'off';
        }
      }
    }
    if (Math.floor(now) % 15 === 0) saveSession();
  });
  audio.addEventListener('ratechange', updatePositionState);
  audio.addEventListener('seeked', updatePositionState);
  audio.addEventListener('ended', () => {
    flushListen();
    const t = track.value;
    if (t?.kind !== 'surah') return;
    bumpStat('surahsListened');
    lastSession.value = null;
    if (sleepEndOfSurah.value) {
      sleepEndOfSurah.value = false;
      status.value = 'paused';
    } else if (repeat.value === 'surah') {
      audio.currentTime = 0;
      void startPlayback();
    } else {
      const go = prefs.value.autoplay ? step(1) : null;
      if (go) go();
      else {
        status.value = 'paused';
        if (prefs.value.autoplay && queue.value) toast('انتهت القائمة');
      }
    }
  });
  audio.addEventListener('error', () => {
    const t = track.value;
    if (!t || t.kind === 'radio' || !audio.src) return;
    if (!retried && navigator.onLine) {
      retried = true;
      const at = audio.currentTime;
      pendingSeek = at;
      audio.load();
      void startPlayback();
      return;
    }
    status.value = 'error';
    errorText.value = navigator.onLine
      ? 'تعذر تشغيل التلاوة. حاول مرة أخرى.'
      : 'لا يوجد اتصال بالإنترنت. السور المحمّلة فقط تعمل بدون إنترنت.';
  });
  window.addEventListener('pagehide', () => {
    flushListen();
    saveSession();
  });
}

// ── Media Session (lock screen / headphones / car) ────────────────────────

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const t = track.value;
  if (!t) return;
  const title = t.kind === 'surah' ? `سورة ${chapter(t.surah).ar}` : t.name;
  const artist = t.kind === 'surah' ? t.recitation.name : 'بث مباشر';
  navigator.mediaSession.metadata = new MediaMetadata({
    title,
    artist,
    album: 'تراتيل',
    artwork: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  });
}

function updatePositionState() {
  if (!('mediaSession' in navigator) || track.value?.kind !== 'surah') return;
  const d = audio.duration;
  if (!Number.isFinite(d) || d <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: d,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime, d),
    });
  } catch {
    /* ignore */
  }
}

if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const set = (a: MediaSessionAction, h: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(a, h);
    } catch {
      /* unsupported action */
    }
  };
  set('play', () => void startPlayback());
  set('pause', () => audio.pause());
  set('nexttrack', next);
  set('previoustrack', prev);
  set('seekbackward', (d) => skip(-(d.seekOffset || 10)));
  set('seekforward', (d) => skip(d.seekOffset || 10));
  set('seekto', (d) => d.seekTime != null && seek(d.seekTime));
  set('stop', stop);
  effect(() => {
    ms.playbackState = status.value === 'playing' ? 'playing' : status.value === 'paused' ? 'paused' : 'none';
  });
}

/** Resume the last listening session (from Home). */
export function resumeLast(): void {
  const s = lastSession.value;
  if (!s) return;
  void playSurah(s.surah, { recitationId: s.recitation, at: Math.max(0, s.time - 2) });
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__player = { audio, time, timings, currentAyah, track, status };
}
