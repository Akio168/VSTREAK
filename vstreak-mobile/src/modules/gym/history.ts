import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

export type HistoryGroup = { exerciseId: string; exercise: Exercise | null; sets: GymSet[] };
export type HistoryEntry = { session: GymSession; groups: HistoryGroup[] };

/** Sessions newest first, each with its sets grouped by exercise. Sessions without sets are omitted. */
export function groupHistory(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  exercises: readonly Exercise[],
): HistoryEntry[] {
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const setsBySession = new Map<string, GymSet[]>();
  for (const s of sets) {
    const list = setsBySession.get(s.sessionId);
    if (list) list.push(s);
    else setsBySession.set(s.sessionId, [s]);
  }

  return [...sessions]
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .flatMap((session) => {
      const own = (setsBySession.get(session.id) ?? []).sort(
        (a, b) => Date.parse(a.performedAt) - Date.parse(b.performedAt),
      );
      if (own.length === 0) return [];
      const groups = new Map<string, HistoryGroup>();
      for (const s of own) {
        const group = groups.get(s.exerciseId);
        if (group) group.sets.push(s);
        else groups.set(s.exerciseId, { exerciseId: s.exerciseId, exercise: exerciseById.get(s.exerciseId) ?? null, sets: [s] });
      }
      return [{ session, groups: [...groups.values()] }];
    });
}
