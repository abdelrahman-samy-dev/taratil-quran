import { beforeEach, describe, expect, it } from 'vitest';
import {
  COURSES,
  type Course,
  courseByKey,
  courseHours,
  learnProgress,
  MUTUN,
  markSeen,
  nextIndex,
  seconds,
  seenCount,
  startedCourses,
} from '../../src/features/learn/learn-data';

const YT_ID = /^[\w-]{11}$/;

describe('learn.json', () => {
  it('has tajweed and riwayat courses with unique keys', () => {
    const keys = COURSES.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(COURSES.filter((c) => c.group === 'tajweed').length).toBeGreaterThan(0);
    expect(COURSES.filter((c) => c.group === 'riwayat').length).toBeGreaterThan(0);
    for (const c of COURSES) {
      expect(['tajweed', 'riwayat']).toContain(c.group);
      expect(c.playlist).toMatch(/^PL[\w-]+$/);
      expect(c.title && c.teacher && c.note).toBeTruthy();
    }
  });

  it.each(COURSES.map((c) => [c.key, c] as const))('%s has clean, unique lessons', (_, c) => {
    expect(c.episodes.length).toBeGreaterThan(5);
    const ids = c.episodes.map((e) => e[0]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [id, label, title, duration] of c.episodes) {
      expect(id).toMatch(YT_ID);
      expect(title).toBeTruthy();
      expect(duration).toMatch(/^(\d+:)?\d{1,2}:\d{2}$/);
      // Short labels: no teacher, no «الحلقة», Arabic-Indic digits, no tatweel used as a separator («الـ» is fine), tidy brackets, no emoji.
      expect(label, title).toBeTruthy();
      expect(label, title).not.toMatch(/سويد|حامد|الحلقة|[0-9]|(^|\s)ـ|ــ|\(\s|\s\)|\[\s|\s\]/);
      expect(label, title).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('lists the mutun recordings once each', () => {
    expect(MUTUN.map((m) => m.key)).toEqual(['jazariyya', 'mufid', 'shatibiyya', 'durra', 'tayyiba']);
    for (const m of MUTUN) expect(m.id).toMatch(YT_ID);
  });

  it('reads durations and rounds a course to whole hours', () => {
    expect(seconds('4:05')).toBe(245);
    expect(seconds('1:02:03')).toBe(3723);
    expect(seconds('')).toBe(0);
    const c = { episodes: [['a', '', '', '40:00'], ['b', '', '', '0:10']] } as unknown as Course;
    expect(courseHours(c)).toBe(1);
  });
});

describe('learning progress', () => {
  const c = courseByKey('jazariyya-swaid')!;
  const id = (i: number) => c.episodes[i][0];

  beforeEach(() => {
    learnProgress.value = {};
  });

  it('starts at the first lesson', () => {
    expect(seenCount(c)).toBe(0);
    expect(nextIndex(c)).toBe(0);
    expect(startedCourses.value).toEqual([]);
  });

  it('continues after the last lesson opened, and counts each lesson once', () => {
    markSeen(c.key, id(0));
    markSeen(c.key, id(3));
    markSeen(c.key, id(3));
    expect(seenCount(c)).toBe(2);
    expect(nextIndex(c)).toBe(4);
    expect(startedCourses.value.map((s) => s.key)).toEqual([c.key]);
  });

  it('wraps round to an earlier unopened lesson, and ends when all are opened', () => {
    markSeen(c.key, id(c.episodes.length - 1));
    expect(nextIndex(c)).toBe(0);
    for (const e of c.episodes) markSeen(c.key, e[0]);
    expect(nextIndex(c)).toBeNull();
  });

  it('ignores lessons no longer in the course', () => {
    learnProgress.value = { [c.key]: { seen: ['gone-video', id(1)], last: 'gone-video' } };
    expect(seenCount(c)).toBe(1);
    expect(nextIndex(c)).toBe(0);
  });
});
