-- Sync between a user's devices. The server only ever sees sealed bytes:
-- the key that opens them stays on the devices (src/features/sync/crypto.ts).
CREATE TABLE IF NOT EXISTS sync_spaces (
  id TEXT PRIMARY KEY,            -- derived from the secret on the device (hex)
  token_hash TEXT NOT NULL,       -- SHA-256 of the access token, hex
  rev INTEGER NOT NULL,           -- bumped on every write
  blob TEXT NOT NULL,             -- AES-GCM sealed copy, base64url
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- One-time pairing codes: the secret sealed with a key from the short code.
CREATE TABLE IF NOT EXISTS sync_pairs (
  pid TEXT PRIMARY KEY,           -- derived from the code (hex)
  box TEXT NOT NULL,
  expires INTEGER NOT NULL        -- ms
);
CREATE INDEX IF NOT EXISTS sync_pairs_expires ON sync_pairs (expires);
