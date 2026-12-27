import {
  analyzeAll,
  analyzeExercise,
  estimatedOneRepMax,
  exerciseSummary,
  heaviestSet,
  weeklyPrs,
  type SetAnalysis,
} from '@/modules/gym/pr';
import type { Exercise, GymSet } from '@/modules/gym/types';

let n = 0;
/** Each call is one minute later than the last, so default sets are in creation order. */
function set(over: Partial<GymSet> & { weightKg?: number | null; reps: number }): GymSet {
  n += 1;
  const at = new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString();
  return {
    id: over.id ?? `s${n}`,
    sessionId: 'sess',
    exerciseId: over.exerciseId ?? 'ex',
    weightKg: over.weightKg === undefined ? 100 : over.weightKg,
    reps: over.reps,
    isWarmup: over.isWarmup ?? false,
    performedAt: over.performedAt ?? at,
    localDate: over.localDate ?? '2026-01-01',
    createdAt: over.createdAt ?? at,
  };
}

const byId = (analyses: SetAnalysis[], id: string) => analyses.find((a) => a.setId === id)!;

describe('estimatedOneRepMax', () => {
  test('one rep is the weight itself', () => {
    expect(estimatedOneRepMax(100, 1)).toBe(100);
  });
  test('uses the Epley formula above one rep', () => {
    expect(estimatedOneRepMax(100, 5)).toBeCloseTo(116.6667, 4);
    expect(estimatedOneRepMax(80, 10)).toBeCloseTo(106.6667, 4);
  });
});

describe('analyzeExercise (weighted)', () => {
  test('the first eligible set is a baseline, not a PR', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const [first] = analyzeExercise('weighted', [a]);
    expect(first).toEqual({ setId: 'a', first: true, prs: [] });
  });

  test('a heavier set at the same reps is both an e1rm and a rep-max PR', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 105, reps: 5 });
    const res = byId(analyzeExercise('weighted', [a, b]), 'b');
    expect(res.first).toBe(false);
    const kinds = res.prs.map((p) => p.kind).sort();
    expect(kinds).toEqual(['e1rm', 'rep_max']);
    const e = res.prs.find((p) => p.kind === 'e1rm')!;
    expect(e.value).toBeCloseTo(122.5, 4);
    expect((e as { previous: number }).previous).toBeCloseTo(116.6667, 4);
    const r = res.prs.find((p) => p.kind === 'rep_max')!;
    expect(r).toMatchObject({ unit: 'kg', value: 105, previous: 100, reps: 5 });
  });

  test('a tie is not a PR', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 100, reps: 5 });
    expect(byId(analyzeExercise('weighted', [a, b]), 'b').prs).toEqual([]);
  });

  test('a lighter set for more reps can be a rep-max PR without being an e1rm PR', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 90, reps: 8 });
    const res = byId(analyzeExercise('weighted', [a, b]), 'b');
    expect(res.prs).toHaveLength(1);
    expect(res.prs[0]).toMatchObject({ kind: 'rep_max', unit: 'kg', value: 90, previous: null, reps: 8 });
  });

  test('a set that an earlier heavier set with at least the same reps dominates is no PR', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 8 });
    const b = set({ id: 'b', weightKg: 90, reps: 5 });
    expect(byId(analyzeExercise('weighted', [a, b]), 'b').prs).toEqual([]);
  });

  test('warm-up sets are ignored entirely, including as the baseline', () => {
    const w = set({ id: 'w', weightKg: 60, reps: 5, isWarmup: true });
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const res = analyzeExercise('weighted', [w, a]);
    expect(res).toHaveLength(1);
    expect(res[0]).toEqual({ setId: 'a', first: true, prs: [] });
  });

  test('sets above 12 reps never count for estimated 1RM', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 60, reps: 15 });
    const res = byId(analyzeExercise('weighted', [a, b]), 'b');
    expect(res.prs.map((p) => p.kind)).toEqual(['rep_max']);
  });

  test('no e1rm PR when no earlier set was eligible for e1rm', () => {
    const a = set({ id: 'a', weightKg: 40, reps: 15 });
    const b = set({ id: 'b', weightKg: 80, reps: 5 });
    const res = byId(analyzeExercise('weighted', [a, b]), 'b');
    expect(res.prs.map((p) => p.kind)).toEqual(['rep_max']);
  });

  test('input order does not matter; sets are sorted by time, then createdAt, then id', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5, performedAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' });
    const b = set({ id: 'b', weightKg: 105, reps: 5, performedAt: '2026-12-02T10:00:00Z', createdAt: '2026-12-02T10:00:00Z' });
    const forward = analyzeExercise('weighted', [a, b]);
    const backward = analyzeExercise('weighted', [b, a]);
    expect(backward).toEqual(forward);
    expect(forward.map((x) => x.setId)).toEqual(['a', 'b']);
  });

  test('equal timestamps fall back to createdAt then id', () => {
    const t = '2026-12-01T10:00:00Z';
    const a = set({ id: 'a', weightKg: 100, reps: 5, performedAt: t, createdAt: '2026-12-01T10:00:01Z' });
    const b = set({ id: 'b', weightKg: 105, reps: 5, performedAt: t, createdAt: '2026-12-01T10:00:02Z' });
    expect(analyzeExercise('weighted', [b, a]).map((x) => x.setId)).toEqual(['a', 'b']);
    const c = set({ id: 'c', weightKg: 100, reps: 5, performedAt: t, createdAt: '2026-12-01T10:00:03Z' });
    const d = set({ id: 'd', weightKg: 105, reps: 5, performedAt: t, createdAt: '2026-12-01T10:00:03Z' });
    expect(analyzeExercise('weighted', [d, c]).map((x) => x.setId)).toEqual(['c', 'd']);
  });

  test('deleting the record-setting set removes the PR it caused (recompute from history)', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 105, reps: 5 });
    const c = set({ id: 'c', weightKg: 102, reps: 5 });
    expect(byId(analyzeExercise('weighted', [a, b, c]), 'c').prs).toEqual([]);
    expect(byId(analyzeExercise('weighted', [a, c]), 'c').prs.map((p) => p.kind).sort()).toEqual(['e1rm', 'rep_max']);
  });
});

describe('analyzeExercise (bodyweight)', () => {
  test('most reps with no added weight is a rep-max PR in reps', () => {
    const a = set({ id: 'a', weightKg: null, reps: 8 });
    const b = set({ id: 'b', weightKg: null, reps: 9 });
    const res = byId(analyzeExercise('bodyweight', [a, b]), 'b');
    expect(res.prs).toHaveLength(1);
    expect(res.prs[0]).toMatchObject({ kind: 'rep_max', unit: 'reps', value: 9, previous: 8 });
  });

  test('equalling or beating nothing is not a PR', () => {
    const a = set({ id: 'a', weightKg: null, reps: 9 });
    const b = set({ id: 'b', weightKg: null, reps: 9 });
    const c = set({ id: 'c', weightKg: null, reps: 8 });
    const res = analyzeExercise('bodyweight', [a, b, c]);
    expect(byId(res, 'b').prs).toEqual([]);
    expect(byId(res, 'c').prs).toEqual([]);
  });

  test('adding weight beats the unweighted best and is never an e1rm PR', () => {
    const a = set({ id: 'a', weightKg: null, reps: 8 });
    const b = set({ id: 'b', weightKg: 10, reps: 5 });
    const res = byId(analyzeExercise('bodyweight', [a, b]), 'b');
    expect(res.prs).toHaveLength(1);
    // the best earlier set at 5 or more reps was the unweighted one, so the previous load is 0
    expect(res.prs[0]).toMatchObject({ kind: 'rep_max', unit: 'kg', value: 10, previous: 0, reps: 5 });
  });
});

describe('analyzeAll', () => {
  const exercises: Exercise[] = [
    { id: 'bench', userId: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted' },
    { id: 'pull', userId: null, slug: 'pull', name: 'Pull-up', equipment: 'bodyweight', kind: 'bodyweight' },
  ];

  test('analyses each exercise separately and keys results by set id', () => {
    const sets = [
      set({ id: 'b1', exerciseId: 'bench', weightKg: 100, reps: 5 }),
      set({ id: 'b2', exerciseId: 'bench', weightKg: 105, reps: 5 }),
      set({ id: 'p1', exerciseId: 'pull', weightKg: null, reps: 8 }),
    ];
    const map = analyzeAll(exercises, sets);
    expect(map.get('b1')!.first).toBe(true);
    expect(map.get('b2')!.prs.length).toBe(2);
    expect(map.get('p1')!.first).toBe(true);
  });

  test('infers the kind for an exercise that is no longer in the list', () => {
    const sets = [
      set({ id: 'x1', exerciseId: 'gone', weightKg: 50, reps: 5 }),
      set({ id: 'x2', exerciseId: 'gone', weightKg: 55, reps: 5 }),
    ];
    expect(analyzeAll([], sets).get('x2')!.prs.map((p) => p.kind).sort()).toEqual(['e1rm', 'rep_max']);
  });
});

describe('weeklyPrs', () => {
  test('keeps PRs whose set date is inside the range, newest first, and excludes first logs', () => {
    const sets = [
      set({ id: 'a', weightKg: 100, reps: 5, localDate: '2026-12-14', performedAt: '2026-12-14T10:00:00Z' }),
      set({ id: 'b', weightKg: 105, reps: 5, localDate: '2026-12-21', performedAt: '2026-12-21T10:00:00Z' }),
      set({ id: 'c', weightKg: 110, reps: 5, localDate: '2026-12-23', performedAt: '2026-12-23T10:00:00Z' }),
      set({ id: 'd', weightKg: 115, reps: 5, localDate: '2026-12-29', performedAt: '2026-12-29T10:00:00Z' }),
    ];
    const analyses = analyzeExercise('weighted', sets);
    const week = weeklyPrs(analyses, { start: '2026-12-21', end: '2026-12-27' });
    expect(week.every((p) => p.localDate >= '2026-12-21' && p.localDate <= '2026-12-27')).toBe(true);
    expect(week.map((p) => p.setId)).toEqual(['c', 'c', 'b', 'b']);
  });
});

describe('exerciseSummary', () => {
  test('weighted: best e1rm and the best weight at each rep count (at least that many reps)', () => {
    const sets = [
      set({ weightKg: 100, reps: 5 }),
      set({ weightKg: 90, reps: 8 }),
      set({ weightKg: 60, reps: 15 }),
      set({ weightKg: 70, reps: 5, isWarmup: true }),
    ];
    const s = exerciseSummary('weighted', sets);
    expect(s.bestE1rm).toBeCloseTo(116.6667, 4);
    const at = (r: number) => s.repMaxes.find((x) => x.reps === r)?.weightKg;
    expect(at(5)).toBe(100);
    expect(at(8)).toBe(90);
    expect(at(12)).toBe(60);
    expect(at(1)).toBe(100);
    expect(s.bestReps).toBeNull();
  });

  test('bodyweight: best reps with no added weight', () => {
    const s = exerciseSummary('bodyweight', [set({ weightKg: null, reps: 8 }), set({ weightKg: null, reps: 11 }), set({ weightKg: 10, reps: 5 })]);
    expect(s.bestReps).toBe(11);
    expect(s.bestE1rm).toBeNull();
  });

  test('empty history gives empty results', () => {
    expect(exerciseSummary('weighted', [])).toEqual({ bestE1rm: null, repMaxes: [], bestReps: null });
  });
});

describe('analyzeExercise (edge cases)', () => {
  const kinds = (res: SetAnalysis) => res.prs.map((p) => p.kind).sort();

  test('a 12-rep set is e1rm-eligible and a 13-rep set is not', () => {
    const base = set({ id: 'base', weightKg: 50, reps: 5 });
    const twelve = byId(analyzeExercise('weighted', [base, set({ id: 'twelve', weightKg: 60, reps: 12 })]), 'twelve');
    expect(kinds(twelve)).toContain('e1rm');
    const thirteen = byId(analyzeExercise('weighted', [base, set({ id: 'thirteen', weightKg: 60, reps: 13 })]), 'thirteen');
    expect(kinds(thirteen)).not.toContain('e1rm');
    expect(kinds(thirteen)).toEqual(['rep_max']);
  });

  test('a heavier lower-rep set after a lighter higher-rep set is an e1rm and a rep-max PR', () => {
    const a = set({ id: 'a', weightKg: 80, reps: 8 });
    const b = set({ id: 'b', weightKg: 100, reps: 5 });
    const res = byId(analyzeExercise('weighted', [a, b]), 'b');
    expect(kinds(res)).toEqual(['e1rm', 'rep_max']);
    const e = res.prs.find((p) => p.kind === 'e1rm')!;
    expect(e.value).toBeCloseTo(116.6667, 4);
    expect((e as { previous: number }).previous).toBeCloseTo(101.3333, 4);
    // The 80 kg x 8 set already covered five reps, so it is the previous best at 5+.
    expect(res.prs.find((p) => p.kind === 'rep_max')).toMatchObject({ unit: 'kg', value: 100, previous: 80, reps: 5 });
  });

  test('an unweighted set after a weighted one with at least as many reps is not a PR', () => {
    const a = set({ id: 'a', weightKg: 10, reps: 8 });
    const b = set({ id: 'b', weightKg: 0, reps: 8 });
    expect(byId(analyzeExercise('weighted', [a, b]), 'b')).toEqual({ setId: 'b', first: false, prs: [] });
  });

  test('a null weight and a zero weight are treated as equal', () => {
    const nullFirst = analyzeExercise('bodyweight', [set({ id: 'a', weightKg: null, reps: 8 }), set({ id: 'b', weightKg: 0, reps: 8 })]);
    expect(byId(nullFirst, 'b').prs).toEqual([]);
    const zeroFirst = analyzeExercise('bodyweight', [set({ id: 'a', weightKg: 0, reps: 8 }), set({ id: 'b', weightKg: null, reps: 9 })]);
    expect(byId(zeroFirst, 'b').prs).toMatchObject([{ kind: 'rep_max', unit: 'reps', value: 9, previous: 8 }]);
  });

  test('mixed ISO offsets are compared as instants, then by createdAt', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5, performedAt: '2026-01-01T12:00:00+02:00', createdAt: '2026-01-01T09:00:00Z' });
    const b = set({ id: 'b', weightKg: 105, reps: 5, performedAt: '2026-01-01T10:00:00Z', createdAt: '2026-01-01T10:30:00Z' });
    const res = analyzeExercise('weighted', [b, a]);
    expect(res.map((r) => r.setId)).toEqual(['a', 'b']);
    expect(res[0].first).toBe(true);
    expect(res[1].prs.length).toBe(2);
  });

  test('the input array is not mutated', () => {
    const input = Object.freeze([
      set({ id: 'late', weightKg: 105, reps: 5 }),
      set({ id: 'early', weightKg: 100, reps: 5, performedAt: '2025-12-31T00:00:00.000Z' }),
    ]);
    const snapshot = [...input];
    expect(() => analyzeExercise('weighted', input)).not.toThrow();
    expect([...input]).toEqual(snapshot);
  });

  test('editing a set changes the PR outcome', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5 });
    const b = set({ id: 'b', weightKg: 105, reps: 5 });
    const before = byId(analyzeExercise('weighted', [a, b]), 'b');
    const after = byId(analyzeExercise('weighted', [a, { ...b, weightKg: 95 }]), 'b');
    expect(before.prs.length).toBe(2);
    expect(after.prs).toEqual([]);
  });
});

describe('weeklyPrs (range edges)', () => {
  test('a set on the end date is included and one a day later is not', () => {
    const a = set({ id: 'a', weightKg: 100, reps: 5, localDate: '2026-01-01' });
    const b = set({ id: 'b', weightKg: 105, reps: 5, localDate: '2026-01-07' });
    const c = set({ id: 'c', weightKg: 110, reps: 5, localDate: '2026-01-08' });
    const analyses = analyzeExercise('weighted', [a, b, c]);
    const inRange = weeklyPrs(analyses, { start: '2026-01-01', end: '2026-01-07' });
    expect(inRange.map((p) => p.setId)).toEqual(['b', 'b']);
  });
});

describe('heaviestSet', () => {
  test('takes the most weight, then the most reps', () => {
    const sets = [set({ weightKg: 90, reps: 12 }), set({ weightKg: 100, reps: 3 }), set({ weightKg: 100, reps: 5 })];
    expect(heaviestSet(sets)).toEqual({ weightKg: 100, reps: 5 });
  });

  test('ignores warm-ups and sets without weight', () => {
    const sets = [
      set({ weightKg: 140, reps: 1, isWarmup: true }),
      set({ weightKg: null, reps: 20 }),
      set({ weightKg: 0, reps: 25 }),
      set({ weightKg: 60, reps: 8 }),
    ];
    expect(heaviestSet(sets)).toEqual({ weightKg: 60, reps: 8 });
  });

  test('is null when no set qualifies', () => {
    expect(heaviestSet([])).toBeNull();
    expect(heaviestSet([set({ weightKg: null, reps: 10 }), set({ weightKg: 80, reps: 5, isWarmup: true })])).toBeNull();
  });
});
