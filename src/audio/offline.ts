import { signal } from '@preact/signals';
import { arNum } from '../lib/arabic';
import { persisted } from '../lib/storage';
import { chapter } from '../quran/data';
import { toast } from '../ui/toast';
import type { DownloadEntry } from './library';
import { surahUrl, type Recitation } from './reciters';

/** Cache shared with the service worker, which serves these files with Range support. */
export const AUDIO_CACHE = 'taratil-audio-offline';

/** url → 'done' | progress (0..1) */
export const downloadState = signal<Record<string, 'done' | number>>({});
export const downloads = persisted<DownloadEntry[]>('downloads', []);

for (const d of downloads.value) downloadState.value[d.url] = 'done';

function setState(url: string, v: 'done' | number | null) {
  const next = { ...downloadState.value };
  if (v == null) delete next[url];
  else next[url] = v;
  downloadState.value = next;
}

type Meta = Pick<DownloadEntry, 'rec' | 'surah' | 'name' | 'style'>;

/** Downloads one file into the offline cache; true when it is stored. `signal` stops it midway. */
export async function downloadSurah(url: string, title: string, meta: Meta = {}, quiet = false, signal?: AbortSignal): Promise<boolean> {
  if (!('caches' in window)) {
    toast('المتصفح لا يدعم التحميل للاستماع بدون إنترنت');
    return false;
  }
  if (typeof downloadState.value[url] === 'number') return false;
  setState(url, 0);
  try {
    // Ask the browser to keep our data even under storage pressure.
    void navigator.storage?.persist?.();
    const res = await fetch(url, { mode: 'cors', signal });
    if (!res.ok || !res.body) throw new Error(String(res.status));
    const total = Number(res.headers.get('content-length')) || 0;
    // Stream straight into the cache (long surahs can be 100+ MB): one branch is stored,
    // the other only counts bytes for the progress ring.
    const [toCache, toCount] = res.body.tee();
    const cache = await caches.open(AUDIO_CACHE);
    const stored = cache.put(
      url,
      new Response(toCache, {
        headers: { 'Content-Type': 'audio/mpeg', ...(total ? { 'Content-Length': String(total) } : {}) },
      }),
    );
    // A stop or a dropped connection fails both branches: the error is handled below.
    stored.catch(() => {});
    const reader = toCount.getReader();
    let got = 0;
    let lastPaint = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (total && Date.now() - lastPaint > 150) {
        lastPaint = Date.now();
        setState(url, got / total);
      }
    }
    await stored;
    const blob = { size: got || total };
    downloads.value = [...downloads.value.filter((d) => d.url !== url), { url, title, size: blob.size, at: Date.now(), ...meta }];
    setState(url, 'done');
    if (!quiet) toast(`تم تحميل ${title}`);
    return true;
  } catch {
    setState(url, null);
    if (!quiet) toast('تعذر التحميل. تأكد من الاتصال وحاول مرة أخرى.');
    return false;
  }
}

/** One surah in one voice, remembered with its recitation for «تلاواتي». */
export function downloadRecitation(rec: Recitation, surah: number, quiet = false, signal?: AbortSignal): Promise<boolean> {
  return downloadSurah(
    surahUrl(rec, surah),
    `سورة ${chapter(surah).ar} - ${rec.name}`,
    { rec: rec.id, surah, name: rec.name, style: rec.style },
    quiet,
    signal,
  );
}

export const isDownloaded = (rec: Recitation, surah: number) => downloadState.value[surahUrl(rec, surah)] === 'done';

export interface BatchState {
  label: string;
  /** Files finished (stored or failed), of `total`. */
  done: number;
  total: number;
  failed: number;
  /** The file being downloaded now: its URL (for its progress) and surah. */
  url?: string;
  surah?: number;
}

/** A running batch download (the whole mushaf, chosen surahs, جزء عمّ, a list), one file at a time. */
export const batchDownload = signal<BatchState | null>(null);
let batchAbort: AbortController | null = null;

type Item = { rec: Recitation; surah: number };

/**
 * Keeps the screen on while a batch runs: a phone that locks its screen suspends the
 * page, and the download with it. Taken again when the page comes back into view.
 */
function keepAwake(): () => void {
  type Lock = { release: () => Promise<void> };
  const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
  if (!wl) return () => {};
  let lock: Lock | null = null;
  let on = true;
  const take = () => {
    if (on && document.visibilityState === 'visible') {
      wl.request('screen')
        .then((l) => (on ? (lock = l) : void l.release()))
        .catch(() => {});
    }
  };
  take();
  document.addEventListener('visibilitychange', take);
  return () => {
    on = false;
    document.removeEventListener('visibilitychange', take);
    void lock?.release().catch(() => {});
  };
}

/**
 * Downloads several surahs one after another (what is already downloaded is skipped, so
 * running it again carries on where it stopped). Ends with a toast, which offers to try
 * the failed ones again.
 */
export async function downloadMany(items: Item[], label: string): Promise<void> {
  if (batchDownload.value) return toast('انتظر حتى ينتهي التحميل الجاري');
  const todo = items.filter((i) => i.rec.surahs.has(i.surah) && !isDownloaded(i.rec, i.surah));
  if (!todo.length) return toast('كلها محمّلة من قبل');
  const abort = new AbortController();
  batchAbort = abort;
  const release = keepAwake();
  const b: BatchState = { label, done: 0, total: todo.length, failed: 0 };
  const failed: Item[] = [];
  for (const i of todo) {
    if (abort.signal.aborted) break;
    batchDownload.value = { ...b, url: surahUrl(i.rec, i.surah), surah: i.surah };
    const ok = await downloadRecitation(i.rec, i.surah, true, abort.signal);
    if (abort.signal.aborted) break;
    b.done++;
    if (!ok && !isDownloaded(i.rec, i.surah)) {
      b.failed++;
      failed.push(i);
    }
  }
  batchDownload.value = null;
  batchAbort = null;
  release();
  if (abort.signal.aborted) {
    toast(`أُوقف التحميل بعد ${arNum(b.done)} من ${arNum(b.total)}. يكمل من حيث توقف إذا بدأته مرة أخرى.`, undefined, 5000);
  } else if (failed.length) {
    toast(
      `تم تحميل ${arNum(b.done - b.failed)} من ${arNum(b.total)}، وتعذّر ${arNum(b.failed)}. تأكد من الاتصال.`,
      { label: 'أعد المحاولة', run: () => void downloadMany(failed, label) },
      8000,
    );
  } else toast(`تم تحميل ${label}`);
}

/** Stops the batch now, the file in progress included (it is not kept half-done). */
export function stopBatchDownload(): void {
  batchAbort?.abort();
}

// ── Sizes before downloading ───────────────────────────────────────────────

/** A file's size from the server (HEAD), remembered for the session; null when unknown. */
const sizes = new Map<string, Promise<number | null>>();
export function remoteSize(url: string): Promise<number | null> {
  let p = sizes.get(url);
  if (!p) {
    p = fetch(url, { method: 'HEAD', mode: 'cors' })
      .then((r) => (r.ok ? Number(r.headers.get('content-length')) || null : null))
      .catch(() => null);
    sizes.set(url, p);
  }
  return p;
}

/**
 * The total size of several files, asked a few at a time. `onStep` reports the bytes
 * found so far and how many files answered, so the total can show as it grows.
 */
export async function totalSize(urls: string[], onStep?: (bytes: number, known: number, asked: number) => void): Promise<{ bytes: number; known: number }> {
  let bytes = 0;
  let known = 0;
  let asked = 0;
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const n = await remoteSize(urls[next++]);
      asked++;
      if (n) {
        bytes += n;
        known++;
      }
      onStep?.(bytes, known, asked);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, urls.length) }, worker));
  return { bytes, known };
}

/** Space the browser still lets this app use, in bytes; null when it does not say. */
export async function freeSpace(): Promise<number | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e?.quota != null ? Math.max(0, e.quota - (e.usage ?? 0)) : null;
  } catch {
    return null;
  }
}

/** Removes several downloads at once (a reciter's, or all of a list's). */
export async function removeDownloads(urls: string[]): Promise<void> {
  for (const u of urls) await removeDownload(u);
}

export async function removeDownload(url: string): Promise<void> {
  try {
    const cache = await caches.open(AUDIO_CACHE);
    await cache.delete(url);
  } catch {
    /* ignore */
  }
  downloads.value = downloads.value.filter((d) => d.url !== url);
  setState(url, null);
}

/** How long a removed download can still be brought back. */
const UNDO_MS = 6000;

/**
 * Removes one download the gentle way: it leaves the lists at once, and the file is
 * deleted a few seconds later unless «تراجع» brings it back (one tap shouldn't lose a
 * download that took minutes).
 */
export function removeDownloadSoftly(url: string, title?: string): void {
  const entry = downloads.value.find((d) => d.url === url);
  downloads.value = downloads.value.filter((d) => d.url !== url);
  setState(url, null);
  const timer = setTimeout(() => void removeDownload(url), UNDO_MS);
  toast(
    title ? `حُذف تحميل ${title}` : 'حُذف التحميل',
    {
      label: 'تراجع',
      run: () => {
        clearTimeout(timer);
        if (entry && !downloads.value.some((d) => d.url === url)) downloads.value = [...downloads.value, entry];
        setState(url, 'done');
      },
    },
    UNDO_MS,
  );
}

export async function clearDownloads(): Promise<void> {
  try {
    await caches.delete(AUDIO_CACHE);
  } catch {
    /* ignore */
  }
  downloads.value = [];
  downloadState.value = {};
}
