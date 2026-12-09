-- Subscribers: one row per browser push subscription.
CREATE TABLE IF NOT EXISTS subs (
  id TEXT PRIMARY KEY,            -- first 16 bytes of SHA-256(endpoint), hex
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  prefs TEXT NOT NULL,            -- NotifyPrefs JSON (src/features/notify/schedule.ts)
  horizon INTEGER NOT NULL,       -- notifications are queued up to this time (ms)
  fails INTEGER NOT NULL DEFAULT 0,
  test_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS subs_horizon ON subs (horizon);

-- Queued notifications for the next few days.
CREATE TABLE IF NOT EXISTS events (
  sub_id TEXT NOT NULL,
  at INTEGER NOT NULL,            -- when to send (ms)
  kind TEXT NOT NULL,             -- prayer | salawat | hadith | friday | occasion
  payload TEXT NOT NULL,          -- PushMessage JSON
  ttl INTEGER NOT NULL,           -- seconds the push service may hold it
  PRIMARY KEY (sub_id, at, kind)
);
CREATE INDEX IF NOT EXISTS events_at ON events (at);
