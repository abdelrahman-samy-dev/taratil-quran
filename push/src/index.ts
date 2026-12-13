/**
 * Taratil push server: Cloudflare Worker + D1, with a cron every minute.
 *
 * Each subscriber's next three days of notifications sit in `events`. The cron
 * takes the due ones off the queue (DELETE … RETURNING, so two runs can never
 * send the same one), sends them, and tops up queues that run short.
 *
 * Routes (the app reaches them as /api/push/… through a Vercel rewrite):
 *   POST /subscribe    { subscription, prefs }   store or update, queue the next days
 *   POST /unsubscribe  { endpoint }
 *   POST /resubscribe  { old, subscription }     the browser replaced the subscription
 *   POST /test         { endpoint }              a sample notification right now
 *   GET  /health
 *
 * It also keeps the sealed sync copies (/sync/…, see sync.ts; the app reaches
 * them as /api/sync/…).
 */
import { normalizePrefs } from '../../src/features/notify/schedule';
import { type QueuedEvent, REFILL_BEFORE, eventsToQueue, nextHorizon, pickSends } from './queue';
import { MAX_BLOB, dropExpiredPairs, syncRoute } from './sync';
import { type PushMessage, type PushSubscriptionJSON, type VapidKeys, isPushEndpoint, sendPush } from './webpush';

export interface Env {
  DB: D1Database;
  VAPID_PUBLIC: string;
  /** Secret (wrangler secret put VAPID_PRIVATE). */
  VAPID_PRIVATE: string;
  VAPID_SUBJECT: string;
  /** Pushes per cron run. Free plan: keep ≤ 30 (10 ms CPU, 50 requests per run). */
  BATCH?: string;
  /** Comma-separated origins allowed to call the API from a browser. */
  ALLOWED_ORIGINS?: string;
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  fails: number;
}

interface EventRow extends QueuedEvent {
  sub_id: string;
}

const PREVIEW_ORIGIN = /^https:\/\/taratil-quran(?:-[a-z0-9-]+)?\.vercel\.app$/;
const MAX_BODY = 8 * 1024;
/** Queues topped up per cron run (each costs a few ms of CPU). */
const REFILLS_PER_RUN = 3;
/** A subscription that failed this many times in a row is dropped. */
const MAX_FAILS = 30;

// ── HTTP ─────────────────────────────────────────────────────────────────────

function allowedOrigin(req: Request, env: Env): string | null {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) || PREVIEW_ORIGIN.test(origin) ? origin : null;
}

function reply(data: unknown, status: number, origin: string | null): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers.Vary = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

/** The JSON body; 'big' when longer than `max`, null when not a JSON object. */
async function readJSON(req: Request, max = MAX_BODY): Promise<Record<string, unknown> | 'big' | null> {
  const text = await req.text();
  if (text.length > max) return 'big';
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function asSubscription(v: unknown): PushSubscriptionJSON | null {
  const s = v as PushSubscriptionJSON | null;
  if (!s || !isPushEndpoint(s.endpoint)) return null;
  const { p256dh, auth } = s.keys ?? {};
  const b64url = /^[A-Za-z0-9_-]+$/;
  if (typeof p256dh !== 'string' || p256dh.length < 80 || p256dh.length > 100 || !b64url.test(p256dh)) return null;
  if (typeof auth !== 'string' || auth.length < 16 || auth.length > 40 || !b64url.test(auth)) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}

async function idOf(endpoint: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(hash).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function vapid(env: Env): VapidKeys {
  return { publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE, subject: env.VAPID_SUBJECT };
}

/** Multi-row INSERTs under D1's 100-parameter limit. */
function insertEvents(db: D1Database, subId: string, events: QueuedEvent[]): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < events.length; i += 19) {
    const chunk = events.slice(i, i + 19);
    const sql = `INSERT OR REPLACE INTO events (sub_id, at, kind, payload, ttl) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?)').join(', ')}`;
    out.push(db.prepare(sql).bind(...chunk.flatMap((e) => [subId, e.at, e.kind, e.payload, e.ttl])));
  }
  return out;
}

async function subscribe(env: Env, body: Record<string, unknown>, now: number): Promise<[unknown, number]> {
  const sub = asSubscription(body.subscription);
  const prefs = normalizePrefs(body.prefs);
  if (!sub || !prefs) return [{ ok: false, error: 'bad request' }, 400];
  const id = await idOf(sub.endpoint);
  const horizon = nextHorizon(prefs, now);
  const events = eventsToQueue(prefs, now, horizon);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO subs (id, endpoint, p256dh, auth, prefs, horizon, fails, test_at, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, ?7, ?7)
       ON CONFLICT(id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs,
         horizon = excluded.horizon, fails = 0, updated_at = excluded.updated_at`,
    ).bind(id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, JSON.stringify(prefs), horizon, now),
    env.DB.prepare('DELETE FROM events WHERE sub_id = ?').bind(id),
    ...insertEvents(env.DB, id, events),
  ]);
  const next = events[0] ? { at: events[0].at, title: (JSON.parse(events[0].payload) as PushMessage).title } : null;
  return [{ ok: true, queued: events.length, next }, 200];
}

async function unsubscribe(env: Env, endpoint: unknown): Promise<void> {
  if (typeof endpoint !== 'string') return;
  const id = await idOf(endpoint);
  await env.DB.batch([env.DB.prepare('DELETE FROM events WHERE sub_id = ?').bind(id), env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(id)]);
}

async function resubscribe(env: Env, body: Record<string, unknown>, now: number): Promise<[unknown, number]> {
  if (typeof body.old !== 'string') return [{ ok: false, error: 'bad request' }, 400];
  const row = await env.DB.prepare('SELECT prefs FROM subs WHERE id = ?').bind(await idOf(body.old)).first<{ prefs: string }>();
  if (!row) return [{ ok: false, error: 'not found' }, 404];
  const result = await subscribe(env, { subscription: body.subscription, prefs: JSON.parse(row.prefs) }, now);
  if (result[1] === 200) await unsubscribe(env, body.old);
  return result;
}

async function test(env: Env, endpoint: unknown, now: number): Promise<[unknown, number]> {
  if (typeof endpoint !== 'string') return [{ ok: false, error: 'bad request' }, 400];
  const id = await idOf(endpoint);
  const row = await env.DB.prepare('SELECT id, endpoint, p256dh, auth, fails, test_at FROM subs WHERE id = ?')
    .bind(id)
    .first<SubRow & { test_at: number }>();
  if (!row) return [{ ok: false, error: 'not found' }, 404];
  if (now - row.test_at < 30_000) return [{ ok: false, error: 'too soon' }, 429];
  await env.DB.prepare('UPDATE subs SET test_at = ? WHERE id = ?').bind(now, id).run();
  const status = await sendPush(
    { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
    { title: 'تراتيل', body: 'هكذا تصلك التنبيهات بإذن الله، حتى والتطبيق مغلق.', url: '/settings#set-notify', tag: 'test', ts: now },
    vapid(env),
    { ttl: 120, urgency: 'high' },
  );
  if (status === 404 || status === 410) await unsubscribe(env, endpoint);
  return [{ ok: status >= 200 && status < 300, status }, 200];
}

async function handle(req: Request, env: Env): Promise<Response> {
  const origin = allowedOrigin(req, env);
  // /api/push/… and /api/sync/… (the dev server proxies with the prefix; Vercel without it).
  const path = new URL(req.url).pathname.replace(/^\/api\/push/, '').replace(/^\/api(?=\/sync\/)/, '') || '/';

  if (req.method === 'OPTIONS') {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }
  if (req.method === 'GET' && path === '/health') return reply({ ok: true }, 200, origin);
  if (req.method !== 'POST') return reply({ ok: false, error: 'not found' }, 404, origin);
  // Browsers always send Origin on POST: pages on other sites may not use this API.
  if (req.headers.has('Origin') && !origin) return reply({ ok: false, error: 'origin not allowed' }, 403, null);

  const isSync = path.startsWith('/sync/');
  const body = await readJSON(req, isSync ? MAX_BLOB + 2048 : MAX_BODY);
  if (body === 'big') return reply({ ok: false, error: 'too large' }, 413, origin);
  if (!body) return reply({ ok: false, error: 'bad request' }, 400, origin);
  const now = Date.now();
  try {
    if (isSync) {
      const [data, status] = await syncRoute(env.DB, path, body, now);
      return reply(data, status, origin);
    }
    switch (path) {
      case '/subscribe': {
        const [data, status] = await subscribe(env, body, now);
        return reply(data, status, origin);
      }
      case '/unsubscribe':
        await unsubscribe(env, body.endpoint);
        return reply({ ok: true }, 200, origin);
      case '/resubscribe': {
        const [data, status] = await resubscribe(env, body, now);
        return reply(data, status, origin);
      }
      case '/test': {
        const [data, status] = await test(env, body.endpoint, now);
        return reply(data, status, origin);
      }
      default:
        return reply({ ok: false, error: 'not found' }, 404, origin);
    }
  } catch (err) {
    console.error('request failed', path, err);
    return reply({ ok: false, error: 'server error' }, 500, origin);
  }
}

// ── Cron ─────────────────────────────────────────────────────────────────────

async function sendDue(env: Env, now: number): Promise<void> {
  const batch = Math.max(1, Math.min(900, Number(env.BATCH) || 30));
  // Claim the due events: deleted here, so an overlapping run cannot send them again.
  const claimed = (
    await env.DB.prepare(
      `DELETE FROM events WHERE rowid IN (SELECT rowid FROM events WHERE at <= ? ORDER BY at LIMIT ?)
       RETURNING sub_id, at, kind, payload, ttl`,
    )
      .bind(now, batch)
      .all<EventRow>()
  ).results;
  const sends = pickSends(claimed, now);
  if (!sends.length) return;

  const ids = [...new Set(sends.map((e) => e.sub_id))];
  const subs = new Map(
    (
      await env.DB.prepare(`SELECT id, endpoint, p256dh, auth, fails FROM subs WHERE id IN (${ids.map(() => '?').join(', ')})`)
        .bind(...ids)
        .all<SubRow>()
    ).results.map((s) => [s.id, s]),
  );

  const outcome = new Map<string, 'ok' | 'fail' | 'gone'>();
  const keys = vapid(env);
  // A few at a time: the waiting is on the network, not the CPU.
  for (let i = 0; i < sends.length; i += 6) {
    await Promise.all(
      sends.slice(i, i + 6).map(async (e) => {
        const s = subs.get(e.sub_id);
        if (!s || outcome.get(s.id) === 'gone') return;
        const status = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.parse(e.payload) as PushMessage, keys, {
          ttl: e.ttl,
          urgency: e.kind === 'prayer' ? 'high' : 'normal',
          topic: e.kind,
        });
        if (status === 404 || status === 410) outcome.set(s.id, 'gone');
        else if (status >= 200 && status < 300) outcome.set(s.id, outcome.get(s.id) === 'fail' ? 'fail' : 'ok');
        else {
          console.warn('push failed', status, new URL(s.endpoint).host);
          outcome.set(s.id, 'fail');
        }
      }),
    );
  }

  const writes: D1PreparedStatement[] = [];
  for (const [id, result] of outcome) {
    const s = subs.get(id)!;
    if (result === 'gone' || (result === 'fail' && s.fails + 1 >= MAX_FAILS)) {
      writes.push(env.DB.prepare('DELETE FROM events WHERE sub_id = ?').bind(id), env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(id));
    } else if (result === 'fail') {
      writes.push(env.DB.prepare('UPDATE subs SET fails = fails + 1 WHERE id = ?').bind(id));
    } else if (s.fails) {
      writes.push(env.DB.prepare('UPDATE subs SET fails = 0 WHERE id = ?').bind(id));
    }
  }
  if (writes.length) await env.DB.batch(writes);
}

async function refill(env: Env, now: number): Promise<void> {
  const rows = (
    await env.DB.prepare('SELECT id, prefs, horizon FROM subs WHERE horizon < ? ORDER BY horizon LIMIT ?')
      .bind(now + REFILL_BEFORE, REFILLS_PER_RUN)
      .all<{ id: string; prefs: string; horizon: number }>()
  ).results;
  for (const row of rows) {
    let prefs = null;
    try {
      prefs = normalizePrefs(JSON.parse(row.prefs));
    } catch {
      /* broken row */
    }
    if (!prefs) {
      await env.DB.batch([env.DB.prepare('DELETE FROM events WHERE sub_id = ?').bind(row.id), env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(row.id)]);
      continue;
    }
    const horizon = nextHorizon(prefs, now);
    const events = eventsToQueue(prefs, Math.max(row.horizon, now), horizon);
    await env.DB.batch([env.DB.prepare('UPDATE subs SET horizon = ? WHERE id = ?').bind(horizon, row.id), ...insertEvents(env.DB, row.id, events)]);
  }
}

export default {
  fetch: handle,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = Date.now();
    ctx.waitUntil(
      (async () => {
        try {
          await sendDue(env, now);
        } catch (err) {
          console.error('send failed', err);
        }
        try {
          await refill(env, now);
        } catch (err) {
          console.error('refill failed', err);
        }
        try {
          await dropExpiredPairs(env.DB, now);
        } catch (err) {
          console.error('pair cleanup failed', err);
        }
      })(),
    );
  },
} satisfies ExportedHandler<Env>;
