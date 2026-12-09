/**
 * Web Push with WebCrypto only (runs on Cloudflare Workers, Node 20+ and browsers):
 * - payload encryption: RFC 8291 (aes128gcm content coding, RFC 8188);
 * - VAPID authorization: RFC 8292 (ES256 JWT).
 */

export interface PushSubscriptionJSON {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface VapidKeys {
  /** Uncompressed P-256 public key (65 bytes), base64url. */
  publicKey: string;
  /** Private scalar `d` (32 bytes), base64url. */
  privateKey: string;
  /** mailto: or https: contact for the push services. */
  subject: string;
}

const enc = new TextEncoder();

export function b64urlEncode(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}

/** Record size written in the header; one record holds the whole payload. */
const RECORD_SIZE = 4096;

/**
 * Encrypts `payload` for one subscription. `salt` and `localKeys` exist for
 * tests; leave them out in real use (fresh random values every message).
 */
export async function encryptPayload(
  sub: PushSubscriptionJSON,
  payload: Uint8Array,
  opts: { salt?: Uint8Array<ArrayBuffer>; localKeys?: CryptoKeyPair } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = b64urlDecode(sub.keys.p256dh);
  const authSecret = b64urlDecode(sub.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('bad p256dh key');
  if (authSecret.length < 16) throw new Error('bad auth secret');
  if (payload.length > RECORD_SIZE - 17 - 86) throw new Error('payload too large');

  const local =
    opts.localKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  // RFC 8291 §3.4: IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info\0" || ua_public || as_public, 32)
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 = padding delimiter of the last (and only) record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))));

  // RFC 8188 header: salt(16) | rs(4) | idlen(1) | keyid(65 = our public key)
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed);
}

let signingKey: { d: string; key: CryptoKey } | null = null;

async function vapidSigningKey(v: VapidKeys): Promise<CryptoKey> {
  if (signingKey?.d === v.privateKey) return signingKey.key;
  const pub = b64urlDecode(v.publicKey);
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x: b64urlEncode(pub.slice(1, 33)),
    y: b64urlEncode(pub.slice(33, 65)),
    d: v.privateKey,
    ext: true,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  signingKey = { d: v.privateKey, key };
  return key;
}

/** `Authorization` header value for a push service (RFC 8292). */
export async function vapidAuthorization(endpoint: string, v: VapidKeys, now = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64urlEncode(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: v.subject })));
  const unsigned = `${head}.${body}`;
  // WebCrypto ECDSA returns r||s (64 bytes), which is exactly the JWS format.
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidSigningKey(v), enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64urlEncode(sig)}, k=${v.publicKey}`;
}

/** The same JWT serves every subscription on one push service for hours: sign once per isolate. */
const authCache = new Map<string, { value: string; until: number }>();

export async function cachedVapidAuthorization(endpoint: string, v: VapidKeys, now = Date.now()): Promise<string> {
  const key = `${new URL(endpoint).origin}|${v.publicKey}`;
  const hit = authCache.get(key);
  if (hit && hit.until > now) return hit.value;
  const value = await vapidAuthorization(endpoint, v, now);
  authCache.set(key, { value, until: now + 11 * 3600_000 }); // the JWT lives 12 hours
  return value;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
  /** When the event happened (ms); shown as the notification time. */
  ts?: number;
}

export interface SendOptions {
  /** Seconds the push service keeps it for an offline device. */
  ttl: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  /** Replaces an undelivered message with the same topic (≤ 32 url-safe chars). */
  topic?: string;
}

/** Push services we deliver to; anything else is refused (no arbitrary outbound requests). */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^push\.services\.mozilla\.com$/,
  /^(?:[a-z0-9-]+\.)*push\.apple\.com$/,
  /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** Sends one message; resolves to the push service's HTTP status (0 = network error). */
export async function sendPush(sub: PushSubscriptionJSON, msg: PushMessage, vapid: VapidKeys, opts: SendOptions): Promise<number> {
  if (!isPushEndpoint(sub.endpoint)) return 400;
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(msg)));
  const headers: Record<string, string> = {
    Authorization: await cachedVapidAuthorization(sub.endpoint, vapid),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(Math.max(0, Math.round(opts.ttl))),
    Urgency: opts.urgency ?? 'high',
  };
  if (opts.topic) headers.Topic = opts.topic;
  try {
    const res = await fetch(sub.endpoint, { method: 'POST', headers, body });
    return res.status;
  } catch {
    return 0;
  }
}
