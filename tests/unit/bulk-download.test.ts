import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/ui/toast', () => ({ toast: vi.fn() }));

import { batchDownload, downloadMany, isDownloaded, remoteSize, stopBatchDownload, totalSize } from '../../src/audio/offline';
import type { Recitation } from '../../src/audio/reciters';
import { toast } from '../../src/ui/toast';

const rec = (id: number): Recitation => ({
  id,
  reciterId: id,
  name: 'قارئ',
  style: 'حفص عن عاصم - مرتل',
  server: `https://s${id}.test/`,
  surahs: new Set([1, 2, 3, 4]),
  timed: false,
  search: '',
});

/** An offline cache in memory, standing in for the browser's. */
function fakeCaches() {
  const store = new Map<string, number>();
  vi.stubGlobal('caches', {
    open: async () => ({
      put: async (url: string, res: Response) => void store.set(url, (await res.arrayBuffer()).byteLength),
      delete: async (url: string) => store.delete(url),
    }),
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(toast).mockClear();
});

describe('sizes before downloading', () => {
  it('adds up what the server says, asking each file once, and leaves out the files it does not size', async () => {
    const asked: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        asked.push(`${init?.method} ${url}`);
        if (url.endsWith('/c.mp3')) throw new TypeError('offline');
        return new Response(null, { headers: { 'content-length': url.endsWith('/a.mp3') ? '1000' : '500' } });
      }),
    );
    const steps: number[] = [];
    const urls = ['https://x.test/a.mp3', 'https://x.test/b.mp3', 'https://x.test/c.mp3'];
    expect(await totalSize(urls, (_b, _k, n) => steps.push(n))).toEqual({ bytes: 1500, known: 2 });
    expect(steps).toHaveLength(3);
    expect(await remoteSize('https://x.test/a.mp3')).toBe(1000);
    expect(asked.filter((a) => a === 'HEAD https://x.test/a.mp3')).toHaveLength(1);
  });
});

describe('downloading several surahs', () => {
  beforeEach(() => fakeCaches());

  it('goes on past a failed file, then offers to try the failed ones again', async () => {
    const r = rec(1);
    let down = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (down && url.endsWith('002.mp3') ? new Response('', { status: 503 }) : new Response('audio'))),
    );
    await downloadMany([1, 2, 3].map((surah) => ({ rec: r, surah })), 'ثلاث سور');
    expect([1, 2, 3].map((s) => isDownloaded(r, s))).toEqual([true, false, true]);
    expect(batchDownload.value).toBeNull();
    const [text, action] = vi.mocked(toast).mock.calls.at(-1)!;
    expect(text).toContain('تم تحميل ٢ من ٣');
    expect(action?.label).toBe('أعد المحاولة');

    down = false;
    action!.run();
    await vi.waitFor(() => expect(isDownloaded(r, 2)).toBe(true));
    await vi.waitFor(() => expect(vi.mocked(toast).mock.calls.at(-1)![0]).toBe('تم تحميل ثلاث سور'));
  });

  it('skips what is already downloaded, so running it again carries on', async () => {
    const r = rec(2);
    const fetch = vi.fn(async () => new Response('audio'));
    vi.stubGlobal('fetch', fetch);
    await downloadMany([{ rec: r, surah: 1 }], 'سورة');
    await downloadMany([1, 2].map((surah) => ({ rec: r, surah })), 'سورتان');
    expect(fetch).toHaveBeenCalledTimes(2);
    await downloadMany([1, 2].map((surah) => ({ rec: r, surah })), 'سورتان');
    expect(vi.mocked(toast).mock.calls.at(-1)![0]).toBe('كلها محمّلة من قبل');
  });

  it('stops at once, the file in progress included, and keeps nothing half-done', async () => {
    const r = rec(3);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')))),
      ),
    );
    const run = downloadMany([1, 2, 3].map((surah) => ({ rec: r, surah })), 'ثلاث سور');
    await vi.waitFor(() => expect(batchDownload.value?.surah).toBe(1));
    stopBatchDownload();
    await run;
    expect(batchDownload.value).toBeNull();
    expect([1, 2, 3].some((s) => isDownloaded(r, s))).toBe(false);
    expect(vi.mocked(toast).mock.calls.at(-1)![0]).toContain('أُوقف التحميل بعد ٠ من ٣');
  });
});
