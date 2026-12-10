import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chapter } from '../../src/quran/data';
import {
  cut,
  linesIn,
  locate,
  markFar,
  markFresh,
  markNear,
  nearStart,
  rangeLabel,
  scopeLabel,
  sequence,
  todayTasks,
  undoFar,
  undoFresh,
  type HifzPlan,
  type LineWeights,
} from '../../src/features/werd/hifz';

const w = JSON.parse(readFileSync('public/data/quran/lines.json', 'utf8')) as LineWeights;

const plan = (over: Partial<HifzPlan> = {}): HifzPlan => ({
  start: '2026-12-01',
  first: 114,
  last: 78,
  daily: 7.5,
  review: 30,
  pos: 0,
  rev: 0,
  days: {},
  ...over,
});

describe('line data', () => {
  it('covers every ayah and sums to the whole mushaf text', () => {
    expect(w).toHaveLength(114);
    expect(w.flat()).toHaveLength(6236);
    const total = w.flat().reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(8800);
    expect(total).toBeLessThan(8840);
    expect(w[1][281]).toBe(15); // the debt verse fills page 48
  });
});

describe('sequence', () => {
  it('walks backwards from An-Nas', () => {
    const seq = sequence(114, 78);
    expect(seq.surahs[0]).toBe(114);
    expect(seq.surahs.at(-1)).toBe(78);
    expect(seq.total).toBe(564);
    expect(locate(seq, 0)).toEqual({ s: 114, a: 1 });
    expect(locate(seq, 6)).toEqual({ s: 113, a: 1 });
    expect(locate(seq, seq.total - 1)).toEqual({ s: 78, a: 40 });
  });

  it('walks forwards from Al-Fatiha', () => {
    const seq = sequence(1, 114);
    expect(seq.total).toBe(6236);
    expect(locate(seq, 7)).toEqual({ s: 2, a: 1 });
  });

  it('can be a single surah', () => {
    const seq = sequence(36, 36);
    expect(seq.total).toBe(83);
  });
});

describe('cut', () => {
  it('never splits an ayah and takes at least one', () => {
    const seq = sequence(2, 2);
    // From 2:282 (a full page) a quarter page still gives that one ayah.
    expect(cut(seq, w, 281, 3.75)).toBe(282);
  });

  it('stays close to the target in long surahs', () => {
    const seq = sequence(2, 2);
    let pos = 7; // after the first page of Al-Baqarah
    for (let day = 0; day < 20; day++) {
      const end = cut(seq, w, pos, 15);
      const lines = linesIn(seq, w, pos, end);
      expect(end).toBeGreaterThan(pos);
      expect(lines).toBeGreaterThan(15 * 0.5);
      expect(lines).toBeLessThan(15 * 1.25 + 0.01);
      pos = end;
    }
  });

  it('groups short surahs and stops at a surah end', () => {
    const seq = sequence(114, 78);
    // Half a page from An-Nas: An-Nas and Al-Falaq, ending on Al-Falaq's last ayah.
    const end = cut(seq, w, 0, 7.5);
    expect(end).toBe(11);
    expect(locate(seq, end - 1)).toEqual({ s: 113, a: 5 });
  });

  it('leaves a single last ayah for the next day only when it is long', () => {
    for (const [first, last, daily] of [[114, 78, 3.75], [114, 78, 7.5], [114, 67, 15], [1, 114, 7.5]] as const) {
      const seq = sequence(first, last);
      for (let pos = 0; pos < seq.total; ) {
        const end = cut(seq, w, pos, daily);
        const tail = locate(seq, end - 1);
        if (chapter(tail.s).verses - tail.a === 1) {
          // Taking it too would make the day more than half again its size.
          expect(linesIn(seq, w, pos, end + 1), `${first}->${last} @${daily} ends ${tail.s}:${tail.a}`).toBeGreaterThan(daily * 1.5);
        }
        pos = end;
      }
    }
  });

  it('swallows a tiny rest of the surah', () => {
    const seq = sequence(1, 114);
    // Al-Fatiha with a target of 3 lines: never leaves one ayah of it for tomorrow.
    const end = cut(seq, w, 0, 3);
    expect(end === 7 || end <= 5).toBe(true);
  });

  it('respects the limit', () => {
    const seq = sequence(114, 78);
    expect(cut(seq, w, 0, 100, 10)).toBe(10);
  });
});

describe('today', () => {
  const seq = sequence(114, 78);

  it('starts with a new portion only', () => {
    const t = todayTasks(plan(), seq, w, '2026-12-01');
    expect(t.fresh).toMatchObject({ from: 0, done: false });
    expect(t.near).toBeNull();
    expect(t.far).toBeNull();
  });

  it('marking keeps the portion fixed for the day and moves the plan on', () => {
    let p = plan();
    const t = todayTasks(p, seq, w, '2026-12-01');
    p = markFresh(p, t.fresh!, '2026-12-01');
    expect(p.pos).toBe(t.fresh!.to);
    const again = todayTasks(p, seq, w, '2026-12-01');
    expect(again.fresh).toEqual({ from: t.fresh!.from, to: t.fresh!.to, done: true });
    p = undoFresh(p, '2026-12-01');
    expect(p.pos).toBe(0);
    expect(p.days).toEqual({});
  });

  it('near review covers the last five study days, far review the rest', () => {
    let p = plan();
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
    const starts: number[] = [];
    for (const d of days) {
      const t = todayTasks(p, seq, w, d);
      starts.push(t.fresh!.from);
      p = markFresh(p, t.fresh!, d);
    }
    const t = todayTasks(p, seq, w, '2026-12-09');
    // Seven study days: the last five start at the third one.
    expect(nearStart(p, '2026-12-09')).toBe(starts[2]);
    expect(t.near).toEqual({ from: starts[2], to: p.pos, done: false });
    expect(t.far).toMatchObject({ from: 0, done: false });
    expect(t.far!.to).toBeLessThanOrEqual(starts[2]);

    // Far review rotates and wraps around.
    p = markFar(p, t.far!, '2026-12-09');
    expect(p.rev).toBe(t.far!.to);
    p = undoFar(p, '2026-12-09');
    expect(p.rev).toBe(0);
    p = markNear(p, '2026-12-09', true);
    expect(todayTasks(p, seq, w, '2026-12-09').near!.done).toBe(true);
    p = markNear(p, '2026-12-09', false);
    expect(p.days['2026-12-09']).toBeUndefined();

    const wrapped = todayTasks({ ...p, rev: starts[2] + 5 }, seq, w, '2026-12-10');
    expect(wrapped.far!.from).toBe(0);
  });

  it('has no new portion once everything is memorised', () => {
    const t = todayTasks(plan({ pos: seq.total }), seq, w, '2026-12-01');
    expect(t.fresh).toBeNull();
  });
});

describe('wording', () => {
  it('labels ranges', () => {
    const back = sequence(114, 78);
    expect(rangeLabel(back, 0, 6)).toBe('سورة الناس كاملة');
    expect(rangeLabel(back, 0, 11)).toBe('الناس، الفلق');
    expect(rangeLabel(back, 0, 13)).toBe('الناس، الفلق، الإخلاص (١–٢)');
    const fwd = sequence(2, 2);
    expect(rangeLabel(fwd, 0, 16)).toBe('سورة البقرة: الآيات ١–١٦');
    expect(rangeLabel(fwd, 281, 282)).toBe('سورة البقرة: الآية ٢٨٢');
  });

  it('names scopes', () => {
    expect(scopeLabel({ first: 114, last: 78 })).toBe('جزء عمّ');
    expect(scopeLabel({ first: 36, last: 36 })).toBe('سورة يس');
    expect(scopeLabel({ first: 67, last: 77 })).toBe('من سورة الملك إلى سورة المرسلات');
  });
});
