/**
 * Sync routes (the app reaches them as /api/sync/… through a Vercel rewrite).
 * The server stores sealed copies it cannot open, so all it checks is who may
 * read or replace a copy (the token) and that two writers do not overwrite
 * each other (the revision).
 *
 *   POST /sync/get     { id, token }               → { rev, blob } (rev 0, blob null: nothing yet) | 403
 *   POST /sync/put     { id, token, base, blob }   → { rev } | 409 { rev } | 403 | 413
 *   POST /sync/delete  { id, token }
 *   POST /sync/pair    { pid, box }                → { expires }
 *   POST /sync/claim   { pid }                     → { box } (once) | 404
 */

/** Largest sealed copy accepted (characters of base64url). */
export const MAX_BLOB = 900_000;
/** A pairing code lives this long. */
export const PAIR_TTL = 10 * 60_000;

const HEX32 = /^[0-9a-f]{32}$/;
const TOKEN = /^[A-Za-z0-9_-]{40,50}$/;
const B64URL = /^[A-Za-z0-9_-]+$/;

export type Result = [unknown, number];

async function sha256(text: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const bad = (): Result => [{ ok: false, error: 'bad request' }, 400];

interface Space {
  token_hash: string;
  rev: number;
  blob: string;
}

async function load(db: D1Database, body: Record<string, unknown>): Promise<{ id: string; hash: string; row: Space | null } | null> {
  const { id, token } = body;
  if (typeof id !== 'string' || !HEX32.test(id) || typeof token !== 'string' || !TOKEN.test(token)) return null;
  const row = await db.prepare('SELECT token_hash, rev, blob FROM sync_spaces WHERE id = ?').bind(id).first<Space>();
  return { id, hash: await sha256(token), row };
}

export async function syncRoute(db: D1Database, path: string, body: Record<string, unknown>, now: number): Promise<Result> {
  switch (path) {
    case '/sync/get': {
      const s = await load(db, body);
      if (!s) return bad();
      // Nothing stored yet is a normal answer (the first device), not an error.
      if (!s.row) return [{ ok: true, rev: 0, blob: null }, 200];
      if (s.row.token_hash !== s.hash) return [{ ok: false, error: 'forbidden' }, 403];
      return [{ ok: true, rev: s.row.rev, blob: s.row.blob }, 200];
    }

    case '/sync/put': {
      const s = await load(db, body);
      const { blob, base } = body;
      if (!s || typeof blob !== 'string' || !B64URL.test(blob) || !Number.isInteger(base)) return bad();
      if (blob.length > MAX_BLOB) return [{ ok: false, error: 'too large' }, 413];
      if (!s.row) {
        if (base !== 0) return [{ ok: false, error: 'conflict', rev: 0 }, 409];
        const created = await db
          .prepare(
            `INSERT INTO sync_spaces (id, token_hash, rev, blob, created_at, updated_at) VALUES (?1, ?2, 1, ?3, ?4, ?4)
             ON CONFLICT(id) DO NOTHING`,
          )
          .bind(s.id, s.hash, blob, now)
          .run();
        return created.meta.changes ? [{ ok: true, rev: 1 }, 200] : [{ ok: false, error: 'conflict' }, 409];
      }
      if (s.row.token_hash !== s.hash) return [{ ok: false, error: 'forbidden' }, 403];
      // Only replaces the revision the device read: a write in between makes it merge again.
      const updated = await db
        .prepare('UPDATE sync_spaces SET blob = ?1, rev = rev + 1, updated_at = ?2 WHERE id = ?3 AND rev = ?4 AND token_hash = ?5')
        .bind(blob, now, s.id, base, s.hash)
        .run();
      if (!updated.meta.changes) return [{ ok: false, error: 'conflict', rev: s.row.rev }, 409];
      return [{ ok: true, rev: (base as number) + 1 }, 200];
    }

    case '/sync/delete': {
      const s = await load(db, body);
      if (!s) return bad();
      if (!s.row) return [{ ok: true }, 200];
      if (s.row.token_hash !== s.hash) return [{ ok: false, error: 'forbidden' }, 403];
      await db.prepare('DELETE FROM sync_spaces WHERE id = ?').bind(s.id).run();
      return [{ ok: true }, 200];
    }

    case '/sync/pair': {
      const { pid, box } = body;
      if (typeof pid !== 'string' || !HEX32.test(pid) || typeof box !== 'string' || !B64URL.test(box) || box.length > 400) return bad();
      const expires = now + PAIR_TTL;
      await db.prepare('INSERT OR REPLACE INTO sync_pairs (pid, box, expires) VALUES (?, ?, ?)').bind(pid, box, expires).run();
      return [{ ok: true, expires }, 200];
    }

    case '/sync/claim': {
      const { pid } = body;
      if (typeof pid !== 'string' || !HEX32.test(pid)) return bad();
      // Taken off the table as it is read: a code works once.
      const row = await db
        .prepare('DELETE FROM sync_pairs WHERE pid = ? AND expires > ? RETURNING box')
        .bind(pid, now)
        .first<{ box: string }>();
      return row ? [{ ok: true, box: row.box }, 200] : [{ ok: false, error: 'not found' }, 404];
    }

    default:
      return [{ ok: false, error: 'not found' }, 404];
  }
}

/** Run from the cron: pairing codes nobody used. */
export async function dropExpiredPairs(db: D1Database, now: number): Promise<void> {
  await db.prepare('DELETE FROM sync_pairs WHERE expires <= ?').bind(now).run();
}
