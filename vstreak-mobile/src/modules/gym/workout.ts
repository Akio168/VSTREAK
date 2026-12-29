import { localDateString } from '@/core/dates';
import { SET_PADDING_MS, sessionDurationMs } from '@/modules/gym/calories';
import type { PrEvent, SetAnalysis } from '@/modules/gym/pr';
import { SESSION_GAP_MS } from '@/modules/gym/sessions';
import type { GymSession, GymSet } from '@/modules/gym/types';

/** The open manual workout with the latest start, or null. */
export function activeWorkout(sessions: readonly GymSession[]): GymSession | null {
  let best: GymSession | null = null;
  for (const s of sessions) {
    if (s.mode !== 'manual' || s.endedAt !== null) continue;
    if (best === null || Date.parse(s.startedAt) > Date.parse(best.startedAt)) best = s;
  }
  return best;
}

/** Whether a workout that was started by hand and holds a set ended on `date`. */
export function finishedWorkoutOn(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  date: string,
  timeZone: string,
): boolean {
  return sessions.some(
    (s) =>
      s.mode === 'manual' &&
      s.endedAt !== null &&
      localDateString(new Date(s.endedAt), timeZone) === date &&
      sets.some((set) => set.sessionId === s.id),
  );
}

export type WorkoutStats = {
  durationMs: number;
  volumeKg: number;
  workingSets: number;
  warmupSets: number;
  exerciseCount: number;
  prs: PrEvent[];
};

/** Volume of the working sets that carry weight. */
export function volumeKg(sets: readonly GymSet[]): number {
  return sets.reduce((sum, s) => sum + (!s.isWarmup && (s.weightKg ?? 0) > 0 ? (s.weightKg as number) * s.reps : 0), 0);
}

export function workoutStats(
  session: GymSession,
  sets: readonly GymSet[],
  analyses: ReadonlyMap<string, SetAnalysis>,
  now: Date,
): WorkoutStats {
  const own = sets.filter((s) => s.sessionId === session.id);
  const working = own.filter((s) => !s.isWarmup);
  return {
    durationMs: sessionDurationMs(session, sets, now),
    volumeKg: volumeKg(own),
    workingSets: working.length,
    warmupSets: own.length - working.length,
    exerciseCount: new Set(own.map((s) => s.exerciseId)).size,
    prs: own.flatMap((s) => analyses.get(s.id)?.prs ?? []),
  };
}

/**
 * Open manual workouts nobody has touched for three hours: close those with sets at their last set plus
 * two minutes, discard (soft-delete) those without any.
 */
export function staleWorkouts(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  now: Date,
): { close: { session: GymSession; endedAt: string }[]; discard: GymSession[] } {
  const close: { session: GymSession; endedAt: string }[] = [];
  const discard: GymSession[] = [];
  for (const session of sessions) {
    if (session.mode !== 'manual' || session.endedAt !== null) continue;
    const times = sets.filter((s) => s.sessionId === session.id).map((s) => Date.parse(s.performedAt));
    const lastActivity = Math.max(Date.parse(session.startedAt), ...times);
    if (now.getTime() - lastActivity < SESSION_GAP_MS) continue;
    if (times.length === 0) {
      discard.push(session);
    } else {
      const end = Math.max(Date.parse(session.startedAt), Math.max(...times) + SET_PADDING_MS);
      close.push({ session, endedAt: new Date(end).toISOString() });
    }
  }
  return { close, discard };
}
