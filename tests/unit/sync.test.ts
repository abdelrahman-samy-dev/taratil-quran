// @vitest-environment node
// (Web Crypto's subtle API is in Node, not in jsdom.)
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { encode } from 'uqr';
import { describe, expect, it } from 'vitest';
import { MAX_BLOB, PAIR_TTL, dropExpiredPairs, syncRoute } from '../../push/src/sync';
import {
  PAIR_LENGTH,
  SECRET_LENGTH,
  codeKind,
  formatCode,
  fromBase32,
  newPairCode,
  newSecret,
  normalizeCode,
  toBase32,
} from '../../src/features/sync/codes';
import { draw } from '../../src/features/sync/QrCode';
import { open, pairKeys, seal, spaceKeys } from '../../src/features/sync/crypto';
import { asDoc, mergeDocs, mergeLastRead, mergeLog, mergeStats, sameData, type SyncDoc } from '../../src/features/sync/merge';

describe('codes', () => {
  it('writes and reads base32', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
    const text = toBase32(bytes);
    expect(text).toHaveLength(SECRET_LENGTH);
    expect([...fromBase32(text)]).toEqual([...bytes]);
  });

  it('makes secrets and pairing codes of the right length, every time different', () => {
    const a = newSecret();
    expect(codeKind(a)).toBe('secret');
    expect(a).not.toBe(newSecret());
    const p = newPairCode();
    expect(p).toHaveLength(PAIR_LENGTH);
    expect(codeKind(p)).toBe('pair');
  });

  it('accepts a code typed loosely', () => {
    expect(normalizeCode(' fv0d3-xa76v ')).toBe('FV0D3XA76V');
    expect(normalizeCode('Oil.ab')).toBe('011AB');
    expect(normalizeCode('كود')).toBe('');
    expect(normalizeCode('ABCU')).toBe(''); // U is not in the alphabet
    expect(codeKind('ABC')).toBe('bad');
  });

  it('groups codes for reading', () => {
    expect(formatCode('FV0D3XA76V')).toBe('FV0D3-XA76V');
    expect(formatCode('0123456789ABCDEFGHJKMNPQRSTVWXYZ')).toBe('0123-4567-89AB-CDEF-GHJK-MNPQ-RSTV-WXYZ');
    expect(normalizeCode(formatCode('0123456789ABCDEFGHJKMNPQRSTVWXYZ'))).toBe('0123456789ABCDEFGHJKMNPQRSTVWXYZ');
  });
});

describe('QR code', () => {
  it('draws exactly the modules of the encoded link', async () => {
    const link = 'https://taratil-quran.vercel.app/settings?pair=FV0D3XA76V#set-sync';
    const { size, d } = await draw(link);
    const want = encode(link, { ecc: 'M', border: 2 });
    expect(size).toBe(want.size);
    const got = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
      for (let i = 0; i < Number(w); i++) got[Number(y)][Number(x) + i] = true;
    }
    expect(got).toEqual(want.data);
  });
});

describe('merge', () => {
  it('joins reading days from two devices', () => {
    const a = { '2026-12-11': { pages: [1, 2], azkar: ['morning'], listen: 30 } };
    const b = {
      '2026-12-11': { pages: [2, 3], azkar: ['evening'], listen: 60, hifz: 1 },
      '2026-12-12': { pages: [9], azkar: [], listen: 0 },
    };
    expect(mergeLog(a, b)).toEqual({
      '2026-12-11': { pages: [1, 2, 3], azkar: ['morning', 'evening'], listen: 60, hifz: 1 },
      '2026-12-12': { pages: [9], azkar: [], listen: 0 },
    });
    expect(mergeLog(null, 'x')).toEqual({});
  });

  it('keeps 400 days of history', () => {
    const log: Record<string, { pages: number[]; azkar: string[]; listen: number }> = {};
    for (let i = 0; i < 410; i++) log[new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10)] = { pages: [1], azkar: [], listen: 0 };
    const out = mergeLog(log, {});
    expect(Object.keys(out)).toHaveLength(400);
    expect(out['2025-01-01']).toBeUndefined();
  });

  it('keeps the larger counter and every badge', () => {
    expect(
      mergeStats(
        { azkarTotal: 10, tasbeehTotal: 5, surahsListened: 1, khatmas: 0, badges: ['a'] },
        { azkarTotal: 4, tasbeehTotal: 50, surahsListened: 2, khatmas: 1, badges: ['b', 'a'] },
      ),
    ).toEqual({ azkarTotal: 10, tasbeehTotal: 50, surahsListened: 2, khatmas: 1, badges: ['a', 'b'] });
  });

  it('keeps the most recent mushaf page', () => {
    expect(mergeLastRead({ page: 5, at: 100 }, { page: 9, at: 200 })).toEqual({ page: 9, at: 200 });
    expect(mergeLastRead({ page: 5, at: 300 }, { page: 9, at: 200 })).toEqual({ page: 5, at: 300 });
    expect(mergeLastRead(null, { page: 9, at: 0 })).toEqual({ page: 9, at: 0 });
  });

  const doc = (data: Record<string, unknown>, mtimes: Record<string, number> = {}): SyncDoc => ({ v: 1, data, mtimes });

  it('takes whole values from the copy changed last; on a tie the other copy wins', () => {
    const local = doc({ bookmarks: ['here'], werd: { pages: 5 }, hifz: { pos: 3 } }, { bookmarks: 300, werd: 100, hifz: 50 });
    const remote = doc({ bookmarks: ['there'], werd: { pages: 10 }, hifz: { pos: 4 } }, { bookmarks: 200, werd: 200, hifz: 50 });
    const out = mergeDocs(local, remote);
    expect(out.data).toEqual({ bookmarks: ['here'], werd: { pages: 10 }, hifz: { pos: 4 } });
    expect(out.mtimes).toEqual({ bookmarks: 300, werd: 200, hifz: 50 });
  });

  it('keeps values only one side has, and joins log / stats', () => {
    const local = doc({ tasmee: { r: '114' }, log: { d1: { pages: [1], azkar: [], listen: 0 } } }, { tasmee: 5, log: 5 });
    const remote = doc({ learn: { x: 1 }, log: { d2: { pages: [2], azkar: [], listen: 0 } } }, { learn: 9, log: 7 });
    const out = mergeDocs(local, remote);
    expect(Object.keys(out.data).sort()).toEqual(['learn', 'log', 'tasmee']);
    expect(Object.keys(out.data.log as object).sort()).toEqual(['d1', 'd2']);
    expect(out.mtimes.log).toBe(7);
    expect(mergeDocs(local, null)).toEqual(local);
  });

  it('compares values, not times', () => {
    expect(sameData(doc({ a: [1] }, { a: 1 }), doc({ a: [1] }, { a: 2 }))).toBe(true);
    expect(sameData(doc({ a: [1] }), doc({ a: [2] }))).toBe(false);
    expect(sameData(doc({ a: [1] }), doc({}))).toBe(false);
  });

  it('trusts only a well-formed copy, and only the synced keys', () => {
    expect(asDoc(null)).toBeNull();
    expect(asDoc({ v: 2, data: {}, mtimes: {} })).toBeNull();
    expect(asDoc({ v: 1, data: [], mtimes: {} })).toBeNull();
    expect(asDoc({ v: 1, data: { bookmarks: [1], theme: 'dark' }, mtimes: { bookmarks: 5, theme: 5, log: -1 } })).toEqual({
      v: 1,
      data: { bookmarks: [1] },
      mtimes: { bookmarks: 5 },
    });
  });
});

describe('crypto', () => {
  const secret = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

  it('derives the same id, token and key on every device', async () => {
    const a = await spaceKeys(secret);
    const b = await spaceKeys(secret);
    expect(a.id).toMatch(/^[0-9a-f]{32}$/);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(b.id).toBe(a.id);
    expect(b.token).toBe(a.token);
    expect(await open(b.key, await seal(a.key, { x: 'سلام' }))).toEqual({ x: 'سلام' });
    const other = await spaceKeys(newSecret());
    expect(other.id).not.toBe(a.id);
    await expect(open(other.key, await seal(a.key, 1))).rejects.toThrow();
  });

  it('seals differently every time, and refuses a changed box', async () => {
    const { key } = await spaceKeys(secret);
    const box1 = await seal(key, { a: 1 });
    expect(box1).not.toBe(await seal(key, { a: 1 }));
    const tampered = box1.slice(0, -2) + (box1.endsWith('A') ? 'BB' : 'AA');
    await expect(open(key, tampered)).rejects.toThrow();
  });

  it('opens a pairing box with the same short code only', async () => {
    const code = newPairCode();
    const a = await pairKeys(code);
    const b = await pairKeys(code);
    expect(a.pid).toMatch(/^[0-9a-f]{32}$/);
    expect(b.pid).toBe(a.pid);
    expect(await open(b.key, await seal(a.key, { secret }))).toEqual({ secret });
    expect((await pairKeys(newPairCode())).pid).not.toBe(a.pid);
  });
});

/** The Worker's D1 calls, on an in-memory SQLite with the real migration. */
function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../push/migrations/0002_sync.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt: D1PreparedStatement = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async first<T>() {
          return (db.prepare(sql).get(...(args as never[])) as T | undefined) ?? null;
        },
        async run() {
          return { meta: { changes: Number(db.prepare(sql).run(...(args as never[])).changes) } };
        },
      };
      return stmt;
    },
  };
}

describe('sync server', () => {
  const id = 'a'.repeat(32);
  const token = 'T'.repeat(43);
  const now = 1_000_000;

  it('keeps one copy per space, guarded by the token and the revision', async () => {
    const db = fakeD1();
    const route = (path: string, body: Record<string, unknown>) => syncRoute(db, path, body, now);

    expect(await route('/sync/get', { id, token })).toEqual([{ ok: true, rev: 0, blob: null }, 200]);
    expect((await route('/sync/put', { id, token, base: 1, blob: 'x' }))[1]).toBe(409);
    expect(await route('/sync/put', { id, token, base: 0, blob: 'one' })).toEqual([{ ok: true, rev: 1 }, 200]);
    // A second first-writer finds the copy already there.
    expect((await route('/sync/put', { id, token, base: 0, blob: 'two' }))[1]).toBe(409);
    expect(await route('/sync/get', { id, token })).toEqual([{ ok: true, rev: 1, blob: 'one' }, 200]);

    const wrong = 'W'.repeat(43);
    expect((await route('/sync/get', { id, token: wrong }))[1]).toBe(403);
    expect((await route('/sync/put', { id, token: wrong, base: 1, blob: 'x' }))[1]).toBe(403);
    expect((await route('/sync/delete', { id, token: wrong }))[1]).toBe(403);

    expect(await route('/sync/put', { id, token, base: 1, blob: 'two' })).toEqual([{ ok: true, rev: 2 }, 200]);
    // A device that read revision 1 must merge again.
    expect(await route('/sync/put', { id, token, base: 1, blob: 'old' })).toEqual([{ ok: false, error: 'conflict', rev: 2 }, 409]);
    expect((await route('/sync/put', { id, token, base: 2, blob: 'x'.repeat(MAX_BLOB + 1) }))[1]).toBe(413);

    expect(await route('/sync/delete', { id, token })).toEqual([{ ok: true }, 200]);
    expect(await route('/sync/get', { id, token })).toEqual([{ ok: true, rev: 0, blob: null }, 200]);
  });

  it('refuses malformed requests', async () => {
    const db = fakeD1();
    for (const [path, body] of [
      ['/sync/get', { id: 'short', token }],
      ['/sync/get', { id, token: 'short' }],
      ['/sync/put', { id, token, base: 0, blob: 'not base64url!' }],
      ['/sync/put', { id, token, base: '0', blob: 'x' }],
      ['/sync/pair', { pid: id, box: 'x'.repeat(401) }],
      ['/sync/claim', { pid: 'nope' }],
    ] as const) {
      expect((await syncRoute(db, path, body, now))[1]).toBe(400);
    }
    expect((await syncRoute(db, '/sync/other', {}, now))[1]).toBe(404);
  });

  it('hands a pairing box out once, within ten minutes', async () => {
    const db = fakeD1();
    const pid = 'b'.repeat(32);
    expect(await syncRoute(db, '/sync/pair', { pid, box: 'sealed' }, now)).toEqual([{ ok: true, expires: now + PAIR_TTL }, 200]);
    expect(await syncRoute(db, '/sync/claim', { pid }, now + 1000)).toEqual([{ ok: true, box: 'sealed' }, 200]);
    expect((await syncRoute(db, '/sync/claim', { pid }, now + 2000))[1]).toBe(404);

    await syncRoute(db, '/sync/pair', { pid, box: 'late' }, now);
    expect((await syncRoute(db, '/sync/claim', { pid }, now + PAIR_TTL))[1]).toBe(404);

    await syncRoute(db, '/sync/pair', { pid, box: 'old' }, now);
    await dropExpiredPairs(db, now + PAIR_TTL);
    expect((await syncRoute(db, '/sync/claim', { pid }, now))[1]).toBe(404);
  });
});
