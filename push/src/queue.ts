/**
 * Turning prefs into queued notifications, and choosing what to send.
 * No D1 here, so it is unit-tested in tests/unit/push-queue.test.ts.
 */
import { type Due, type NotifyPrefs, anyEnabled, eventsBetween } from '../../src/features/notify/schedule';
import HADITH from './hadith.json';
import type { PushMessage } from './webpush';

const MIN = 60_000;
const DAY = 86_400_000;

/** How far ahead notifications are queued for each subscriber. */
export const HORIZON = 3 * DAY;
/** Queue more once less than this is left. */
export const REFILL_BEFORE = DAY;
/** Never deliver something this late (the worker was down, or the queue was long). */
export const STALE = 30 * MIN;

export interface QueuedEvent {
  at: number;
  kind: string;
  /** JSON of the PushMessage. */
  payload: string;
  ttl: number;
}

const hadith = HADITH as Record<string, Record<string, string>>;

export function message(d: Due): PushMessage {
  const body = (d.hadith && hadith[d.hadith.book]?.[String(d.hadith.number)]) || d.body;
  return { title: d.title, body, url: d.url, tag: d.tag, ts: d.at };
}

/** Events in (from, to] ready to store. */
export function eventsToQueue(p: NotifyPrefs, from: number, to: number): QueuedEvent[] {
  if (!anyEnabled(p)) return [];
  return eventsBetween(p, from, to).map((d) => ({ at: d.at, kind: d.kind, ttl: d.ttl, payload: JSON.stringify(message(d)) }));
}

/** Where the queue reaches after a refill; far away when nothing is switched on. */
export function nextHorizon(p: NotifyPrefs, now: number): number {
  return anyEnabled(p) ? now + HORIZON : now + 365 * DAY;
}

export interface Claimed {
  sub_id: string;
  at: number;
  kind: string;
}

/**
 * Of the events taken off the queue, the ones to send: not stale, and only the
 * newest per subscriber and kind (no burst of salawat after an outage).
 */
export function pickSends<T extends Claimed>(rows: T[], now: number): T[] {
  const newest = new Map<string, T>();
  for (const r of rows) {
    if (r.at > now || now - r.at > STALE) continue;
    const k = `${r.sub_id}|${r.kind}`;
    const seen = newest.get(k);
    if (!seen || r.at > seen.at) newest.set(k, r);
  }
  return [...newest.values()].sort((a, b) => a.at - b.at);
}
