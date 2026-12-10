/**
 * Web Push in the browser: permission, the subscription, and keeping the push
 * server in step with the user's choices. Loaded on demand (settings screen,
 * or at start-up once notifications are on).
 */
import { effect, signal } from '@preact/signals';
import { read, remove, write } from '../../lib/storage';
import { PUSH_API, VAPID_PUBLIC_KEY } from './config';
import { buildPrefs, notifyChoices, setChoice } from './state';

export type PushSupport = 'ok' | 'ios-install' | 'unsupported';

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone only allows push in an app added to the home screen. */
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
  return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
}

export const pushBusy = signal(false);
/** A problem to show under the controls, or ''. */
export const pushError = signal('');

export const DENIED_TEXT = 'الإشعارات محظورة لهذا الموقع في المتصفح. اسمح بها من إعدادات الموقع ثم عد إلى هنا.';

function keyBytes(): Uint8Array<ArrayBuffer> {
  const b64 = VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  let timer = 0;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('service worker not ready')), 10_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A subscription made with another key (an old server) can't be used. */
function sameKey(sub: PushSubscription): boolean {
  const k = sub.options?.applicationServerKey;
  if (!k) return true;
  const a = new Uint8Array(k);
  const b = keyBytes();
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

async function currentSubscription(create: boolean): Promise<PushSubscription | null> {
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub)) {
    await sub.unsubscribe().catch(() => false);
    sub = null;
  }
  if (!sub && create) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() });
  }
  return sub;
}

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${PUSH_API}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const SYNC_KEY = 'notify:synced';
/** Send the same prefs again after a week anyway, in case the server lost them. */
const RESYNC_MS = 7 * 86_400_000;

/** Tells the server about the subscription and prefs, unless it already knows them. */
async function sync(sub: PushSubscription, force = false): Promise<void> {
  const payload = { subscription: sub.toJSON(), prefs: buildPrefs() };
  const key = JSON.stringify(payload);
  const last = read<{ key: string; at: number } | null>(SYNC_KEY, null);
  if (!force && last?.key === key && Date.now() - last.at < RESYNC_MS) return;
  const res = await post('subscribe', payload);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  write(SYNC_KEY, { key, at: Date.now() });
}

/** Asks for permission (call from a tap), subscribes and registers with the server. */
export async function enablePush(): Promise<boolean> {
  if (pushSupport() !== 'ok') return false;
  pushBusy.value = true;
  pushError.value = '';
  try {
    // Safari wants requestPermission straight from the tap, before any other await.
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') {
      pushError.value = perm === 'denied' ? DENIED_TEXT : 'لم تُمنح الإذن بعد. اضغط «تفعيل الإشعارات» واختر «سماح».';
      return false;
    }
    const sub = await currentSubscription(true);
    if (!sub) throw new Error('no subscription');
    setChoice('on', true);
    try {
      await sync(sub, true);
    } catch (err) {
      setChoice('on', false);
      throw err;
    }
    startPushSync();
    return true;
  } catch {
    pushError.value = 'تعذّر تفعيل الإشعارات الآن. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.';
    return false;
  } finally {
    pushBusy.value = false;
  }
}

export async function disablePush(): Promise<void> {
  pushBusy.value = true;
  pushError.value = '';
  try {
    const sub = pushSupport() === 'ok' ? await currentSubscription(false).catch(() => null) : null;
    if (sub) {
      await post('unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
      await sub.unsubscribe().catch(() => false);
    }
  } finally {
    setChoice('on', false);
    remove(SYNC_KEY);
    pushBusy.value = false;
  }
}

/** Asks the server for a sample notification; returns a line to show. */
export async function sendTest(): Promise<string> {
  try {
    const sub = await currentSubscription(false);
    if (!sub) return 'الإشعارات غير مفعّلة على هذا الجهاز.';
    await sync(sub);
    const res = await post('test', { endpoint: sub.endpoint });
    if (res.status === 429) return 'أُرسل إشعار قبل لحظات؛ انتظر نصف دقيقة ثم جرّب مرة أخرى.';
    const data = (await res.json()) as { ok?: boolean };
    return data.ok ? 'أُرسل إشعار تجريبي، وسيظهر خلال ثوانٍ.' : 'لم يقبل المتصفح الإشعار التجريبي. أوقف الإشعارات ثم فعّلها من جديد.';
  } catch {
    return 'تعذّر الإرسال الآن. تأكد من الاتصال بالإنترنت.';
  }
}

let started = false;
let timer = 0;

async function syncSoon(): Promise<void> {
  if (!notifyChoices.value.on || Notification.permission !== 'granted') return;
  try {
    // Recreates the subscription if the browser dropped it (permission still granted).
    const sub = await currentSubscription(true);
    if (sub) await sync(sub);
    pushError.value = '';
  } catch {
    pushError.value = 'تعذّر حفظ إعدادات الإشعارات على الخادم، وسنعيد المحاولة تلقائيًا.';
  }
}

/** Keeps the server up to date whenever a setting that changes the times changes. Idempotent. */
export function startPushSync(): void {
  if (started || pushSupport() !== 'ok') return;
  started = true;
  if (Notification.permission === 'denied' && notifyChoices.value.on) {
    // Blocked from the browser's settings: the subscription is gone with it.
    setChoice('on', false);
    remove(SYNC_KEY);
  }
  effect(() => {
    if (!notifyChoices.value.on) return;
    void JSON.stringify(buildPrefs()); // subscribes this effect to every setting the prefs use
    clearTimeout(timer);
    timer = window.setTimeout(() => void syncSoon(), 1500);
  });
}
