# Taratil push and sync server

Sends Taratil's notifications while the app is closed: prayer times, «الصلاة على النبي ﷺ», the daily hadith, Friday, Islamic occasions and the hifz reminder. It also keeps the sealed copy that links a user's devices (see Sync below).

- Cloudflare Worker + D1, with a cron every minute. Free plan is enough to start.
- Times and texts come from `src/features/notify/schedule.ts`, the same code the app uses.
- Web Push encryption and VAPID are in `src/webpush.ts` (WebCrypto only; tested against `http_ece` in `tests/unit/webpush.test.ts`).
- Each subscriber has the next three days queued in `events`. Every minute the cron:
  1. takes due events off the queue;
  2. sends them;
  3. tops up queues that run short.
- The app calls `/api/push/*` on its own origin. On Vercel, `vercel.json` rewrites that path to this Worker. Locally, Vite proxies it to `wrangler dev`.

## Sync

- The app seals the user's progress on the device (AES-GCM, `src/features/sync/crypto.ts`) before sending it. The Worker stores bytes it cannot open, in `sync_spaces` (`migrations/0002_sync.sql`).
- Every linked device holds one secret (the «كود الاسترجاع»). The space id, an access token and the key all come from it with HKDF. The Worker keeps only the SHA-256 of the token.
- Each write names the revision it read. If another device wrote in between, the Worker answers 409 and the app merges again (`src/features/sync/merge.ts`).
- Pairing: a 10-character code. PBKDF2 turns it into a lookup id and a key. The box with the sealed secret lives 10 minutes in `sync_pairs` and is handed out once. The cron removes unused boxes.
- Routes, all `POST` with JSON: `/sync/get`, `/sync/put`, `/sync/delete`, `/sync/pair`, `/sync/claim` (the app calls `/api/sync/*`). A copy may be up to 900 KB.

## Local

```sh
cd push
npm install
npm run db:local        # create the tables
npm run dev             # http://127.0.0.1:8787, cron via /__scheduled
```

`push/.dev.vars` (git-ignored) must hold `VAPID_PRIVATE=<d>`. The key pair is backed up outside the repo; its public half is in `wrangler.jsonc` and `src/features/notify/config.ts`.

Then run `npm run build` and `npm run preview` in the app. Settings › الإشعارات on http://localhost:5181 talks to the local Worker.

## Deploy (once)

```sh
npx wrangler login
npx wrangler d1 create taratil-push       # put the database_id into wrangler.jsonc
npm run db:remote
npx wrangler secret put VAPID_PRIVATE     # the private key (d): exactly 43 chars, no newline or BOM
npm run deploy                            # prints https://taratil-push.<account>.workers.dev
```

After deploying, put the Worker URL in the `/api/push/:path*` and `/api/sync/:path*` rewrites in `vercel.json`.

A new migration (such as `0002_sync.sql`) goes to the live database with `npm run db:remote` before `npm run deploy`.

## Limits

On the free plan each cron run sends up to `BATCH` (30) notifications. Free runs have 10 ms of CPU and 50 outbound requests. Anything not sent in a run goes out in the next minute.

Notifications more than 30 minutes late are dropped. On the paid plan, raise `BATCH` to a few hundred.
