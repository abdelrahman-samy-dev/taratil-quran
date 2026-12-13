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

/** Downloads one file into the offline cache; true when it is stored. */
export async function downloadSurah(url: string, title: string, meta: Meta = {}, quiet = false): Promise<boolean> {
  if (!('caches' in window)) {
    toast('المتصفح لا يدعم التحميل للاستماع بدون إنترنت');
    return false;
  }
  if (typeof downloadState.value[url] === 'number') return false;
  setState(url, 0);
  try {
    // Ask the browser to keep our data even under storage pressure.
    void navigator.storage?.persist?.();
    const res = await fetch(url, { mode: 'cors' });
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
export function downloadRecitation(rec: Recitation, surah: number, quiet = false): Promise<boolean> {
  return downloadSurah(
    surahUrl(rec, surah),
    `سورة ${chapter(surah).ar} - ${rec.name}`,
    { rec: rec.id, surah, name: rec.name, style: rec.style },
    quiet,
  );
}

export const isDownloaded = (rec: Recitation, surah: number) => downloadState.value[surahUrl(rec, surah)] === 'done';

/** A running batch download («حمّل جزء عمّ», «حمّل القائمة»), one file at a time. */
export const batchDownload = signal<{ label: string; done: number; total: number; failed: number } | null>(null);
let batchStop = false;

export async function downloadMany(items: { rec: Recitation; surah: number }[], label: string): Promise<void> {
  if (batchDownload.value) return toast('انتظر حتى ينتهي التحميل الجاري');
  const todo = items.filter((i) => i.rec.surahs.has(i.surah) && !isDownloaded(i.rec, i.surah));
  if (!todo.length) return toast('كلها محمّلة من قبل');
  batchStop = false;
  const b = { label, done: 0, total: todo.length, failed: 0 };
  batchDownload.value = { ...b };
  for (const i of todo) {
    if (batchStop) break;
    const ok = await downloadRecitation(i.rec, i.surah, true);
    b.done++;
    if (!ok) b.failed++;
    batchDownload.value = { ...b };
  }
  batchDownload.value = null;
  if (batchStop) toast(`أُوقف التحميل بعد ${arNum(b.done)} من ${arNum(b.total)}`);
  else if (b.failed) toast(`تم تحميل ${arNum(b.done - b.failed)} من ${arNum(b.total)}، وتعذّر الباقي. تأكد من الاتصال وأعد المحاولة.`);
  else toast(`تم تحميل ${label}`);
}

export function stopBatchDownload(): void {
  batchStop = true;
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
