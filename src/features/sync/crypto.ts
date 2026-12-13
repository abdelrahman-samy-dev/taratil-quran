/**
 * End-to-end encryption for sync, with the browser's Web Crypto.
 *
 * From the secret (only ever on the user's devices) come three values:
 * - `id`: where the copy is kept on the server;
 * - `token`: proves the right to read and replace it (the server keeps only its hash);
 * - `key`: AES-GCM key the copy is sealed with. The server never sees it.
 *
 * A pairing code is short, so its key is stretched with PBKDF2; it lives ten
 * minutes and can be claimed once.
 */
import { fromBase32 } from './codes';

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export interface SpaceKeys {
  id: string;
  token: string;
  key: CryptoKey;
}

export async function spaceKeys(secret: string): Promise<SpaceKeys> {
  const raw = fromBase32(secret);
  const base = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('taratil-sync-v1'), info: enc.encode(info) });
  const [id, token] = await Promise.all([
    crypto.subtle.deriveBits(params('id'), base, 128),
    crypto.subtle.deriveBits(params('auth'), base, 256),
  ]);
  const key = await crypto.subtle.deriveKey(params('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { id: hex(new Uint8Array(id)), token: b64url(new Uint8Array(token)), key };
}

export async function pairKeys(code: string): Promise<{ pid: string; key: CryptoKey }> {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('taratil-pair-v1'), iterations: 150_000 }, base, 384),
  );
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { pid: hex(bits.slice(0, 16)), key };
}

/** JSON → base64url(iv ‖ AES-GCM ciphertext). */
export async function seal(key: CryptoKey, value: unknown): Promise<string> {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64url(out);
}

/** Throws if the box was not sealed with this key, or was changed. */
export async function open<T>(key: CryptoKey, box: string): Promise<T> {
  const bytes = unb64url(box);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return JSON.parse(dec.decode(pt)) as T;
}
