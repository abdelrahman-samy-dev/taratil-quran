/**
 * The «تعلّم» section: courses on Hafs tajweed and on the other narrations, and the
 * mutun chanted by their teachers, all embedded from YouTube. Built by
 * scripts/build-learn.mjs, which reads each playlist from its own channel and keeps
 * only videos that allow embedding.
 */
import { computed } from '@preact/signals';
import data from '../../data/learn.json';
import { persisted } from '../../lib/storage';

export type CourseGroup = 'tajweed' | 'riwayat';

/** [video id, short label, YouTube title, duration "m:ss" or "h:mm:ss"] */
export type Episode = [id: string, label: string, title: string, duration: string];

export interface Course {
  key: string;
  group: CourseGroup;
  title: string;
  teacher: string;
  channel: string;
  playlist: string;
  note: string;
  episodes: Episode[];
}

export interface MatnRecording {
  key: string;
  title: string;
  author: string;
  id: string;
  note: string;
}

export const COURSES = data.courses as Course[];
export const MUTUN = data.mutun as MatnRecording[];

export const courseByKey = (key: string) => COURSES.find((c) => c.key === key);

/** Seconds in "m:ss" or "h:mm:ss" (0 when unknown). */
export function seconds(d: string): number {
  if (!d) return 0;
  return d.split(':').reduce((t, p) => t * 60 + Number(p), 0);
}

/** Total length of a course, in whole hours (at least 1). */
export const courseHours = (c: Course) => Math.max(1, Math.round(c.episodes.reduce((t, e) => t + seconds(e[3]), 0) / 3600));

export const playlistUrl = (c: Course) => `https://www.youtube.com/playlist?list=${c.playlist}`;

/** What the learner opened in each course, and the last lesson they opened. */
export interface CourseProgress {
  seen: string[];
  last?: string;
}

export const learnProgress = persisted<Record<string, CourseProgress>>('learn', {});

export function markSeen(course: string, id: string) {
  const all = learnProgress.value;
  const p = all[course] ?? { seen: [] };
  learnProgress.value = { ...all, [course]: { seen: p.seen.includes(id) ? p.seen : [...p.seen, id], last: id } };
}

/** Lessons of this course that were opened, counting only ones still in it. */
export function seenCount(c: Course): number {
  const seen = new Set(learnProgress.value[c.key]?.seen ?? []);
  return c.episodes.filter((e) => seen.has(e[0])).length;
}

/**
 * Where to continue: the first lesson after the last one opened that has not been
 * opened yet, else the first unopened lesson; null when every lesson was opened.
 */
export function nextIndex(c: Course): number | null {
  const p = learnProgress.value[c.key];
  const seen = new Set(p?.seen ?? []);
  const from = p?.last ? c.episodes.findIndex((e) => e[0] === p.last) + 1 : 0;
  for (let i = 0; i < c.episodes.length; i++) {
    const at = (from + i) % c.episodes.length;
    if (!seen.has(c.episodes[at][0])) return at;
  }
  return null;
}

/** Courses the learner has started, in list order. */
export const startedCourses = computed(() => COURSES.filter((c) => (learnProgress.value[c.key]?.seen.length ?? 0) > 0));
