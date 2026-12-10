// Minimal types for the parts of http_ece the Web Push tests use.
declare module 'http_ece' {
  import type { ECDH } from 'node:crypto';

  interface Params {
    version: 'aes128gcm';
    privateKey?: ECDH;
    dh?: string | Buffer;
    authSecret?: Buffer;
    salt?: Buffer;
  }

  const ece: {
    encrypt(buffer: Buffer, params: Params): Buffer;
    decrypt(buffer: Buffer, params: Params): Buffer;
  };
  export default ece;
}
