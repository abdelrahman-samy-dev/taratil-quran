/** Public half of the push server's VAPID key pair (push/wrangler.jsonc has the same value). */
export const VAPID_PUBLIC_KEY = 'BBDZyAbx-otZ26bTrZWv-M2vfL7U479CXlhmH_r49KeIm5znLdAjjP5YszeAx65GbkYpXo6XtoDNc8_xge9rKZU';

/**
 * The push server, on the app's own origin: vercel.json rewrites /api/push/* to
 * the Cloudflare Worker, and the dev server proxies it to `wrangler dev`.
 */
export const PUSH_API = '/api/push';
