# Taratil push server

Sends Taratil's notifications while the app is closed: prayer times, «الصلاة على النبي ﷺ», the daily hadith, Friday and Islamic occasions.

- Cloudflare Worker + D1, with a cron every minute. Free plan is enough to start.
- Times and texts come from `src/features/notify/schedule.ts`, the same code the app uses.
- Web Push encryption and VAPID are in `src/webpush.ts` (WebCrypto only; tested against `http_ece` in `tests/unit/webpush.test.ts`).
- Each subscriber has the next three days queued in `events`. Every minute the cron:
  1. takes due events off the queue;
  2. sends them;
  3. tops up queues that run short.
- The app calls `/api/push/*` on its own origin. On Vercel, `vercel.json` rewrites that path to this Worker. Locally, Vite proxies it to `wrangler dev`.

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

After deploying, put the Worker URL in the `/api/push/:path*` rewrite in `vercel.json`.

## Limits

On the free plan each cron run sends up to `BATCH` (30) notifications. Free runs have 10 ms of CPU and 50 outbound requests. Anything not sent in a run goes out in the next minute.

Notifications more than 30 minutes late are dropped. On the paid plan, raise `BATCH` to a few hundred.
