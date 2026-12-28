import { e1rmEligible, estimatedOneRepMax, type PrEvent } from '@/modules/gym/pr';
import type { Exercise, ExerciseKind, GymSet } from '@/modules/gym/types';

/** One row per exercise: the week's estimated 1RM record if there is one, otherwise its rep record; the latest wins. */
export function weekRecords(events: readonly PrEvent[]): PrEvent[] {
  const best = new Map<string, PrEvent>();
  for (const e of events) {
    const current = best.get(e.exerciseId);
    if (current === undefined || rank(e, current) > 0) best.set(e.exerciseId, e);
  }
  return [...best.values()].sort((a, b) => b.localDate.localeCompare(a.localDate));
}

function rank(a: PrEvent, b: PrEvent): number {
  if (a.kind !== b.kind) return a.kind === 'e1rm' ? 1 : -1;
  if (a.kind === 'e1rm') return a.value - b.value;
  return a.localDate.localeCompare(b.localDate) || a.weightKg - b.weightKg || a.reps - b.reps;
}

export type AllTimeRecord = {
  exerciseId: string;
  localDate: string;
  weightKg: number;
  reps: number;
  /** Null when no set qualifies for an estimate: unweighted, more than 12 reps, or a bodyweight exercise. */
  e1rm: number | null;
};

/**
 * The best set of every exercise. Weighted: the best estimated 1RM, or the heaviest set if none qualifies.
 * Bodyweight: the most reps without added weight, or the heaviest set if weight was always added.
 */
export function allTimeRecords(exercises: readonly Exercise[], sets: readonly GymSet[]): AllTimeRecord[] {
  const kinds = new Map(exercises.filter((e) => !e.archived).map((e) => [e.id, e.kind]));
  const best = new Map<string, AllTimeRecord>();
  for (const s of sets) {
    const kind = kinds.get(s.exerciseId);
    if (kind === undefined || s.isWarmup) continue;
    const weightKg = s.weightKg ?? 0;
    const record: AllTimeRecord = {
      exerciseId: s.exerciseId,
      localDate: s.localDate,
      weightKg,
      reps: s.reps,
      e1rm: e1rmEligible(kind, s) ? estimatedOneRepMax(weightKg, s.reps) : null,
    };
    const current = best.get(s.exerciseId);
    if (current === undefined || better(kind, record, current)) best.set(s.exerciseId, record);
  }
  return [...best.values()].sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0) || b.reps - a.reps);
}

function better(kind: ExerciseKind, a: AllTimeRecord, b: AllTimeRecord): boolean {
  if (kind === 'bodyweight' && (a.weightKg === 0) !== (b.weightKg === 0)) return a.weightKg === 0;
  if (a.e1rm !== null || b.e1rm !== null) return (a.e1rm ?? 0) > (b.e1rm ?? 0);
  return a.weightKg > b.weightKg || (a.weightKg === b.weightKg && a.reps > b.reps);
}
