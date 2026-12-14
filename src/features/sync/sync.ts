/**
 * Sync between the user's devices, without an account.
 *
 * Every linked device holds the same secret. A sync reads the sealed copy from
 * the server, merges it with this device's progress (merge.ts), shows what
 * changed, and writes the result back if it differs. The server only keeps
 * sealed bytes and a revision number; two devices writing at once are told
 * apart by the revision, and the second one merges again.
 */
import { signal } from '@preact/signals';
import { applyValue, persisted, read, readRaw, remove, write, writeHooks } from '../../lib/storage';
import { toast } from '../../ui/toast';
import { codeKind, newPairCode, newSecret, normalizeCode } from './codes';
import { open, pairKeys, seal, spaceKeys } from './crypto';
import { SYNC_KEYS, SYNC_KEY_SET, asDoc, mergeDocs, sameData, type SyncDoc } from './merge';

export interface SyncState {
  /** The secret («كود الاسترجاع»), base32. */
  secret: string;
  /** Server revision last seen. */
  rev: number;
  /** Last successful sync (ms), 0 before the first. */
  at: number;
}

/** Device-only (never in backups, never synced). */
export const syncState = persisted<SyncState | null>('sync', null);
const MTIMES = 'sync:mtimes';
/**
 * Set when sync stopped here because the copy was deleted from the server
 * (from another device), so Settings can say why. Device-only too.
 */
export const syncEnded = persisted<boolean>('sync:ended', false);

export const syncBusy = signal(false);
/** A problem to show, or ''. */
export const syncError = signal('');

const API = '/api/sync';
/** A pairing code is valid this long (the server keeps the same limit). */
export const PAIR_MS = 10 * 60_000;

/** User-facing errors (Arabic). */
export class SyncError extends Error {}

const OFFLINE = 'تعذّر الاتصال بخادم المزامنة. تأكد من الاتصال بالإنترنت، وستُعاد المحاولة تلقائيًا.';

async function call(path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new SyncError(OFFLINE);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status >= 500) throw new SyncError(OFFLINE);
  return { status: res.status, data };
}

/* ── Local copy ──────────────────────────────────────────────────────────── */

function localDoc(): SyncDoc {
  const data: Record<string, unknown> = {};
  for (const k of SYNC_KEYS) {
    const raw = readRaw(k);
    if (raw == null) continue;
    try {
      data[k] = JSON.parse(raw);
    } catch {
      /* unreadable: leave it out */
    }
  }
  return { v: 1, data, mtimes: read<Record<string, number>>(MTIMES, {}) };
}

/** Stores the merged values that differ here, and their times. */
function applyDoc(local: SyncDoc, merged: SyncDoc): number {
  let changed = 0;
  for (const k of SYNC_KEYS) {
    if (!(k in merged.data)) continue;
    if (JSON.stringify(local.data[k]) === JSON.stringify(merged.data[k])) continue;
    applyValue(k, merged.data[k]);
    changed++;
  }
  write(MTIMES, merged.mtimes);
  return changed;
}

// Record when synced progress changes here, then sync a little later.
let soon = 0;
writeHooks.add((key) => {
  if (!SYNC_KEY_SET.has(key) || !syncState.peek()) return;
  write(MTIMES, { ...read<Record<string, number>>(MTIMES, {}), [key]: Date.now() });
  clearTimeout(soon);
  soon = window.setTimeout(() => void syncNow().catch(() => undefined), 4000);
});

/* ── Sync ────────────────────────────────────────────────────────────────── */

let running: Promise<void> | null = null;
let again = false;

async function runOnce(): Promise<void> {
  const st = syncState.peek();
  if (!st) return;
  const k = await spaceKeys(st.secret);
  for (let attempt = 0; attempt < 3; attempt++) {
    const got = await call('get', { id: k.id, token: k.token });
    let remote: SyncDoc | null = null;
    let rev = 0;
    if (got.status === 403) throw new SyncError('هذا الكود لا يطابق البيانات على الخادم.');
    if (got.status !== 200) throw new SyncError(OFFLINE);
    if (typeof got.data.blob === 'string') {
      rev = Number(got.data.rev) || 0;
      remote = asDoc(await open(k.key, got.data.blob).catch(() => null));
      if (!remote) throw new SyncError('بيانات المزامنة على الخادم لا تُقرأ بهذا الكود.');
    } else if (st.rev > 0) {
      // This device saw a copy before, and now there is none: it was deleted
      // (the server never drops a copy by itself). Stop here instead of
      // uploading it again; the progress on this device stays.
      if (syncState.peek()?.secret !== st.secret) return;
      unlink();
      syncEnded.value = true;
      toast('توقفت المزامنة على هذا الجهاز لأن نسختك حُذفت من الخادم.', undefined, 6000);
      return;
    }

    const local = localDoc();
    const merged = mergeDocs(local, remote);
    if (syncState.peek()?.secret !== st.secret) return; // unlinked meanwhile
    applyDoc(local, merged);

    if (!remote || !sameData(merged, remote)) {
      const put = await call('put', { id: k.id, token: k.token, base: rev, blob: await seal(k.key, merged) });
      if (put.status === 409) continue; // another device wrote first: merge again
      if (put.status === 413) throw new SyncError('بياناتك أكبر من المسموح للمزامنة.');
      if (put.status !== 200) throw new SyncError(OFFLINE);
      rev = Number(put.data.rev) || rev + 1;
    }
    if (syncState.peek()?.secret === st.secret) syncState.value = { secret: st.secret, rev, at: Date.now() };
    return;
  }
  throw new SyncError('تعذّرت المزامنة الآن لكثرة التغييرات من أجهزة أخرى. ستُعاد المحاولة.');
}

/** Syncs now (one run at a time; a call during a run queues one more). */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  syncBusy.value = true;
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
      syncError.value = '';
    } catch (err) {
      syncError.value = err instanceof SyncError ? err.message : OFFLINE;
      throw err;
    } finally {
      running = null;
      syncBusy.value = false;
    }
  })();
  return running;
}

let started = false;
let lastFocus = 0;

/** Syncs at start, when the app comes back to the screen, and when the connection returns. */
export function startSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const kick = () => {
    if (!syncState.peek()) return;
    void syncNow().catch(() => undefined);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastFocus < 30_000) return;
    lastFocus = Date.now();
    kick();
  });
  window.addEventListener('online', kick);
  kick();
}

/* ── Linking ─────────────────────────────────────────────────────────────── */

/** First device: a new secret; this device's progress is the starting copy. */
export async function startNew(): Promise<void> {
  const now = Date.now();
  const mtimes: Record<string, number> = {};
  for (const k of SYNC_KEYS) if (readRaw(k) != null) mtimes[k] = now;
  write(MTIMES, mtimes);
  syncEnded.value = false;
  syncState.value = { secret: newSecret(), rev: 0, at: 0 };
  startSync();
  await syncNow();
}

/**
 * Joins with a pairing code from another device, or with the recovery code.
 * This device's progress is merged in; where both differ, the others' copy wins.
 */
export async function join(input: string): Promise<void> {
  const code = normalizeCode(input);
  const kind = codeKind(code);
  if (kind === 'bad') throw new SyncError('الكود غير مكتمل. اكتبه كما يظهر على الجهاز الآخر.');
  let secret = code;
  if (kind === 'pair') {
    const { pid, key } = await pairKeys(code);
    const res = await call('claim', { pid });
    if (res.status !== 200) throw new SyncError('الكود غير صحيح أو انتهت صلاحيته. أنشئ كودًا جديدًا من الجهاز الآخر.');
    const box = await open<{ secret?: string }>(key, String(res.data.box)).catch(() => null);
    if (!box?.secret || codeKind(box.secret) !== 'secret') throw new SyncError('الكود غير صحيح أو انتهت صلاحيته.');
    secret = box.secret;
  } else {
    const k = await spaceKeys(secret);
    const res = await call('get', { id: k.id, token: k.token });
    if (res.status === 403) throw new SyncError('هذا الكود لا يطابق البيانات على الخادم.');
    if (res.status !== 200) throw new SyncError(OFFLINE);
    if (typeof res.data.blob !== 'string') throw new SyncError('لا توجد بيانات محفوظة بهذا الكود.');
  }
  if (syncState.peek()?.secret === secret) return syncNow();
  write(MTIMES, {});
  syncEnded.value = false;
  syncState.value = { secret, rev: 0, at: 0 };
  startSync();
  await syncNow();
}

/** A one-time code for another device; the server holds the sealed secret ten minutes. */
export async function createPairCode(): Promise<{ code: string; expires: number }> {
  const st = syncState.peek();
  if (!st) throw new SyncError('فعّل المزامنة على هذا الجهاز أولًا.');
  const code = newPairCode();
  const { pid, key } = await pairKeys(code);
  const res = await call('pair', { pid, box: await seal(key, { secret: st.secret }) });
  if (res.status !== 200) throw new SyncError(OFFLINE);
  return { code, expires: Number(res.data.expires) || Date.now() + PAIR_MS };
}

/** Stops syncing here; the progress on this device stays. */
export function unlink(): void {
  clearTimeout(soon);
  syncState.value = null;
  remove(MTIMES);
  syncError.value = '';
}

/**
 * Deletes the copy on the server, then unlinks. Other linked devices keep their
 * own data and stop syncing at their next sync (see runOnce).
 */
export async function deleteRemote(): Promise<void> {
  const st = syncState.peek();
  if (!st) return;
  const k = await spaceKeys(st.secret);
  const res = await call('delete', { id: k.id, token: k.token });
  if (res.status !== 200 && res.status !== 404) throw new SyncError(OFFLINE);
  unlink();
}
