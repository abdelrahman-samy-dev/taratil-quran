/**
 * Codes people read and type: the sync secret («كود الاسترجاع», 32 characters)
 * and the short one-time pairing code (10 characters). Crockford's base32:
 * no I, L, O or U, and typed O / I / L are read as 0 / 1 / 1.
 */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Bytes of the sync secret: 160 bits, written as 32 characters. */
export const SECRET_BYTES = 20;
export const SECRET_LENGTH = 32;
/** Characters of a pairing code: 50 bits, enough for a code that lives ten minutes. */
export const PAIR_LENGTH = 10;

function random(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

/** Base32 of whole 5-byte groups (no padding needed for 20 bytes). */
export function toBase32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(acc >>> (bits - 5)) & 31];
      bits -= 5;
    }
    acc &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(acc << (5 - bits)) & 31];
  return out;
}

export function fromBase32(text: string): Uint8Array<ArrayBuffer> {
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const ch of text) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('not base32');
    acc = (acc << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((acc >>> (bits - 8)) & 255);
      bits -= 8;
    }
    acc &= (1 << bits) - 1;
  }
  return new Uint8Array(out);
}

/** Uppercase, without spaces or dashes, with look-alike letters read as digits; '' if anything else is left. */
export function normalizeCode(input: string): string {
  const s = input
    .toUpperCase()
    .replace(/[\s\-–_.]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return [...s].every((c) => ALPHABET.includes(c)) ? s : '';
}

export type CodeKind = 'pair' | 'secret' | 'bad';

export function codeKind(code: string): CodeKind {
  if (code.length === PAIR_LENGTH) return 'pair';
  if (code.length === SECRET_LENGTH) return 'secret';
  return 'bad';
}

export function newSecret(): string {
  return toBase32(random(SECRET_BYTES));
}

export function newPairCode(): string {
  // 50 random bits: 7 bytes, the first 10 characters.
  return toBase32(random(7)).slice(0, PAIR_LENGTH);
}

/** «K7QM-2X9T-…» in groups of four, or «K7QM2-X9TD4» for a pairing code. */
export function formatCode(code: string): string {
  const size = code.length === PAIR_LENGTH ? 5 : 4;
  return code.match(new RegExp(`.{1,${size}}`, 'g'))?.join('-') ?? code;
}
