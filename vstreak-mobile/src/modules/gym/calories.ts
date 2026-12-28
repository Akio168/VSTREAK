import type { GymSession, GymSet } from '@/modules/gym/types';

/** MET for general resistance (weight) training: "multiple exercises, 8-15 reps at varied resistance" (Compendium of Physical Activities, code 02054). Approximate. */
export const RESISTANCE_TRAINING_MET = 3.5;

/** The last set of an auto session takes about this long. */
export const SET_PADDING_MS = 2 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

export function sessionDurationMs(session: GymSession, sets: readonly GymSet[], now: Date): number {
  if (session.mode === 'manual') {
    const end = session.endedAt ? Date.parse(session.endedAt) : now.getTime();
    return Math.max(0, end - Date.parse(session.startedAt));
  }
  const times = sets.filter((s) => s.sessionId === session.id).map((s) => Date.parse(s.performedAt));
  if (times.length === 0) return 0;
  return Math.max(...times) - Math.min(...times) + SET_PADDING_MS;
}

export function estimateKcal(durationMs: number, bodyweightKg: number | null): number | null {
  if (bodyweightKg === null) return null;
  return Math.round(RESISTANCE_TRAINING_MET * bodyweightKg * (durationMs / HOUR_MS));
}

/** An auto session whose sets were all deleted, with no stored calories. It is not a workout. */
export function isEmptyRemnant(session: GymSession, ownSets: readonly GymSet[]): boolean {
  return session.mode === 'auto' && ownSets.length === 0 && session.caloriesSource === null;
}

export type SessionCalories = {
  kcal: number | null;
  source: 'manual' | 'health' | 'estimate' | null;
  needsBodyweight: boolean;
};

/** A stored manual or health value wins; otherwise the estimate is derived. Estimates are never stored. */
export function sessionCalories(
  session: GymSession,
  sets: readonly GymSet[],
  bodyweightKg: number | null,
  now: Date,
): SessionCalories {
  if ((session.caloriesSource === 'manual' || session.caloriesSource === 'health') && session.caloriesKcal !== null) {
    return { kcal: session.caloriesKcal, source: session.caloriesSource, needsBodyweight: false };
  }
  const kcal = estimateKcal(sessionDurationMs(session, sets, now), bodyweightKg);
  if (kcal === null) return { kcal: null, source: null, needsBodyweight: true };
  return { kcal, source: 'estimate', needsBodyweight: false };
}

export function validateManualCalories(kcal: number | null): string | null {
  if (kcal === null || !Number.isFinite(kcal) || kcal < 0 || kcal > 20000) return 'Calories must be between 0 and 20000.';
  return null;
}
