import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import ece from 'http_ece';
import { describe, expect, it } from 'vitest';
import {
  type PushSubscriptionJSON,
  b64urlDecode,
  b64urlEncode,
  encryptPayload,
  isPushEndpoint,
  vapidAuthorization,
} from '../../push/src/webpush';

/** A browser's side of a subscription, made with node:crypto (independent of the code under test). */
function browser() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const sub: PushSubscriptionJSON = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    keys: { p256dh: b64urlEncode(ecdh.getPublicKey()), auth: b64urlEncode(auth) },
  };
  return { ecdh, auth, sub };
}

async function importLocal(ecdh: ReturnType<typeof createECDH>): Promise<CryptoKeyPair> {
  const pub = ecdh.getPublicKey();
  const jwk = { kty: 'EC', crv: 'P-256', x: b64urlEncode(pub.subarray(1, 33)), y: b64urlEncode(pub.subarray(33, 65)) };
  const privateKey = await crypto.subtle.importKey('jwk', { ...jwk, d: b64urlEncode(ecdh.getPrivateKey()) }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  return { privateKey, publicKey };
}

describe('Web Push encryption (RFC 8291)', () => {
  it('a browser can decrypt it (checked with http_ece)', async () => {
    const { ecdh, auth, sub } = browser();
    const text = JSON.stringify({ title: 'حان الآن وقت صلاة المغرب', body: 'اللهم صلِّ وسلم وبارك على نبينا محمد' });
    const sealed = await encryptPayload(sub, new TextEncoder().encode(text));
    const plain = ece.decrypt(Buffer.from(sealed), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth });
    expect(plain.toString('utf8')).toBe(text);
  });

  it('matches http_ece byte for byte with the same keys and salt', async () => {
    const { auth, sub } = browser();
    const local = createECDH('prime256v1');
    local.generateKeys();
    const salt = randomBytes(16);
    const payload = Buffer.from('When I grow up, I want to be a watermelon');

    const ours = await encryptPayload(sub, payload, { salt: new Uint8Array(salt), localKeys: await importLocal(local) });
    const theirs = ece.encrypt(payload, {
      version: 'aes128gcm',
      privateKey: local,
      dh: sub.keys.p256dh,
      authSecret: auth,
      salt,
    });
    expect(b64urlEncode(ours)).toBe(b64urlEncode(theirs));
  });

  it('refuses broken keys and oversized payloads', async () => {
    const { sub } = browser();
    await expect(encryptPayload({ ...sub, keys: { ...sub.keys, p256dh: 'AAAA' } }, new Uint8Array(1))).rejects.toThrow();
    await expect(encryptPayload(sub, new Uint8Array(4000))).rejects.toThrow('payload too large');
  });
});

describe('VAPID (RFC 8292)', () => {
  it('signs a JWT the push service can verify', async () => {
    const server = createECDH('prime256v1');
    server.generateKeys();
    const vapid = {
      publicKey: b64urlEncode(server.getPublicKey()),
      privateKey: b64urlEncode(server.getPrivateKey()),
      subject: 'mailto:push@example.com',
    };
    const now = Date.UTC(2026, 11, 10);
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/xyz', vapid, now);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)!;
    expect(m).not.toBeNull();
    expect(m[4]).toBe(vapid.publicKey);

    const claims = JSON.parse(Buffer.from(b64urlDecode(m[2])).toString('utf8'));
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: 'mailto:push@example.com' });

    const pub = server.getPublicKey();
    const key = createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: b64urlEncode(pub.subarray(1, 33)), y: b64urlEncode(pub.subarray(33, 65)) },
      format: 'jwk',
    });
    const ok = verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(b64urlDecode(m[3])));
    expect(ok).toBe(true);
  });
});

describe('isPushEndpoint', () => {
  it('allows the real push services only', () => {
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/a:b',
      'https://fcm.googleapis.com/wp/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QGx',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ]) {
      expect(isPushEndpoint(ok)).toBe(true);
    }
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/a',
      'https://evil.com/fcm.googleapis.com',
      'https://fcm.googleapis.com.evil.com/x',
      'https://localhost:8787/x',
      'javascript:alert(1)',
      42,
    ]) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });
});
