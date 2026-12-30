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

/** Where the app ends a forgotten workout: two minutes after its last set, and never before its start. Null without sets. */
function forgottenEnd(session: GymSession, sets: readonly GymSet[]): number | null {
  const times = sets.filter((s) => s.sessionId === session.id).map((s) => Date.parse(s.performedAt));
  return times.length === 0 ? null : Math.max(Date.parse(session.startedAt), Math.max(...times) + SET_PADDING_MS);
}

/**
 * Whether a workout that was started and finished by hand and holds a set ended on `date`. Finish stores the moment it
 * is pressed, so an end exactly where the app puts it means that the workout was forgotten.
 */
export function finishedWorkoutOn(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  date: string,
  timeZone: string,
): boolean {
  return sessions.some((s) => {
    if (s.mode !== 'manual' || s.endedAt === null || localDateString(new Date(s.endedAt), timeZone) !== date) return false;
    const forgotten = forgottenEnd(s, sets);
    return forgotten !== null && Date.parse(s.endedAt) !== forgotten;
  });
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
    const end = forgottenEnd(session, sets);
    if (end === null) discard.push(session);
    else close.push({ session, endedAt: new Date(end).toISOString() });
  }
  return { close, discard };
}
