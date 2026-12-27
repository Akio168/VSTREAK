import type { Exercise, ExerciseKind, GymSet } from '@/modules/gym/types';

export const E1RM_MAX_REPS = 12;

const EPSILON = 1e-9;

export function estimatedOneRepMax(weightKg: number, reps: number): number {
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

type PrBase = { setId: string; exerciseId: string; localDate: string; reps: number; weightKg: number };
export type E1rmPr = PrBase & { kind: 'e1rm'; value: number; previous: number };
export type RepMaxPr = PrBase & { kind: 'rep_max'; unit: 'kg' | 'reps'; value: number; previous: number | null };
export type PrEvent = E1rmPr | RepMaxPr;

export type SetAnalysis = { setId: string; first: boolean; prs: PrEvent[] };

function compareSets(a: GymSet, b: GymSet): number {
  const byTime = Date.parse(a.performedAt) - Date.parse(b.performedAt);
  if (byTime !== 0) return byTime;
  const byCreated = Date.parse(a.createdAt) - Date.parse(b.createdAt);
  if (byCreated !== 0) return byCreated;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const weightOf = (s: GymSet) => s.weightKg ?? 0;

export function e1rmEligible(kind: ExerciseKind, s: GymSet): boolean {
  return kind === 'weighted' && weightOf(s) > 0 && s.reps <= E1RM_MAX_REPS;
}

/** PR analysis for one exercise. Warm-ups are ignored. Results are chronological. */
export function analyzeExercise(kind: ExerciseKind, sets: readonly GymSet[]): SetAnalysis[] {
  const eligible = sets.filter((s) => !s.isWarmup).sort(compareSets);
  const results: SetAnalysis[] = [];
  const earlier: GymSet[] = [];
  let bestE1rm: number | null = null;

  for (const s of eligible) {
    const weight = weightOf(s);
    const prs: PrEvent[] = [];

    if (earlier.length === 0) {
      results.push({ setId: s.id, first: true, prs });
    } else {
      const base: PrBase = {
        setId: s.id,
        exerciseId: s.exerciseId,
        localDate: s.localDate,
        reps: s.reps,
        weightKg: weight,
      };

      if (e1rmEligible(kind, s) && bestE1rm !== null) {
        const value = estimatedOneRepMax(weight, s.reps);
        if (value - bestE1rm > EPSILON) prs.push({ ...base, kind: 'e1rm', value, previous: bestE1rm });
      }

      const dominated = earlier.some((e) => weightOf(e) >= weight && e.reps >= s.reps);
      if (!dominated) {
        if (weight > 0) {
          const heavier = earlier.filter((e) => e.reps >= s.reps).map(weightOf);
          prs.push({
            ...base,
            kind: 'rep_max',
            unit: 'kg',
            value: weight,
            previous: heavier.length > 0 ? Math.max(...heavier) : null,
          });
        } else {
          prs.push({
            ...base,
            kind: 'rep_max',
            unit: 'reps',
            value: s.reps,
            previous: Math.max(...earlier.map((e) => e.reps)),
          });
        }
      }
      results.push({ setId: s.id, first: false, prs });
    }

    earlier.push(s);
    if (e1rmEligible(kind, s)) {
      const value = estimatedOneRepMax(weight, s.reps);
      bestE1rm = bestE1rm === null ? value : Math.max(bestE1rm, value);
    }
  }
  return results;
}

/** Analyses every exercise in the history. The map is keyed by set id. */
export function analyzeAll(exercises: readonly Exercise[], sets: readonly GymSet[]): Map<string, SetAnalysis> {
  const kinds = new Map(exercises.map((e) => [e.id, e.kind]));
  const byExercise = new Map<string, GymSet[]>();
  for (const s of sets) {
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }

  const out = new Map<string, SetAnalysis>();
  for (const [exerciseId, list] of byExercise) {
    const kind: ExerciseKind =
      kinds.get(exerciseId) ?? (list.some((s) => weightOf(s) > 0) ? 'weighted' : 'bodyweight');
    for (const analysis of analyzeExercise(kind, list)) out.set(analysis.setId, analysis);
  }
  return out;
}

/** PRs set within the date range (inclusive, local dates), newest first. First logs have no PRs, so they never appear. */
export function weeklyPrs(analyses: Iterable<SetAnalysis>, range: { start: string; end: string }): PrEvent[] {
  const events: PrEvent[] = [];
  for (const a of analyses) {
    for (const p of a.prs) {
      if (p.localDate >= range.start && p.localDate <= range.end) events.push(p);
    }
  }
  return events.sort((a, b) => (a.localDate < b.localDate ? 1 : a.localDate > b.localDate ? -1 : 0));
}

/** The working set with the most weight; more reps break a tie. Sets without weight do not count. */
export function heaviestSet(sets: readonly GymSet[]): { weightKg: number; reps: number } | null {
  let best: { weightKg: number; reps: number } | null = null;
  for (const s of sets) {
    const weightKg = weightOf(s);
    if (s.isWarmup || weightKg <= 0) continue;
    if (best === null || weightKg > best.weightKg || (weightKg === best.weightKg && s.reps > best.reps)) {
      best = { weightKg, reps: s.reps };
    }
  }
  return best;
}

export type ExerciseSummary = {
  bestE1rm: number | null;
  repMaxes: { reps: number; weightKg: number }[];
  bestReps: number | null;
};

/** Headline numbers for the exercise page. Warm-ups are ignored. */
export function exerciseSummary(kind: ExerciseKind, sets: readonly GymSet[]): ExerciseSummary {
  const eligible = sets.filter((s) => !s.isWarmup);

  let bestE1rm: number | null = null;
  for (const s of eligible) {
    if (e1rmEligible(kind, s)) {
      const value = estimatedOneRepMax(weightOf(s), s.reps);
      bestE1rm = bestE1rm === null ? value : Math.max(bestE1rm, value);
    }
  }

  const repMaxes: { reps: number; weightKg: number }[] = [];
  for (let reps = 1; reps <= E1RM_MAX_REPS; reps += 1) {
    const weights = eligible.filter((s) => s.reps >= reps && weightOf(s) > 0).map(weightOf);
    if (weights.length > 0) repMaxes.push({ reps, weightKg: Math.max(...weights) });
  }

  const unweighted = eligible.filter((s) => weightOf(s) === 0).map((s) => s.reps);
  return { bestE1rm, repMaxes, bestReps: unweighted.length > 0 ? Math.max(...unweighted) : null };
}
