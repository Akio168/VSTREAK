import { useCallback, useMemo } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import { useProfile } from '@/core/profile/profile';
import { validateManualCalories } from '@/modules/gym/calories';
import { gymKeys } from '@/modules/gym/keys';
import { sessionToDeleteRow, sessionToRow, sessionWithCaloriesToRow } from '@/modules/gym/mappers';
import type { GymSession, GymSet } from '@/modules/gym/types';
import { activeWorkout, staleWorkouts } from '@/modules/gym/workout';

export type StartResult = { ok: true; session: GymSession; resumed: boolean } | { ok: false; message: string };
export type FinishResult =
  | { ok: true; outcome: 'finished'; session: GymSession }
  | { ok: true; outcome: 'discarded' }
  | { ok: false; message: string };

/** Cancel an in-flight fetch (only when the cache is loaded), then replace the sessions cache. */
function putSessions(
  queryClient: QueryClient,
  userId: string,
  next: GymSession[],
  cachedBefore: GymSession[] | undefined,
) {
  if (cachedBefore !== undefined) void queryClient.cancelQueries({ queryKey: gymKeys.sessions(userId) });
  queryClient.setQueryData<GymSession[]>(gymKeys.sessions(userId), next);
}

/** Workout mode: start or resume, finish or discard, edit calories, and close forgotten workouts. */
export function useWorkout(options?: { now?: () => Date }) {
  const queryClient = useQueryClient();
  const { session: auth } = useAuth();
  const { data: profile } = useProfile();
  const write = useWriteRecord();
  const userId = auth?.user.id;
  const clock = options?.now ?? (() => new Date());

  const start = useCallback((): StartResult => {
    if (!userId) return { ok: false, message: 'You are signed out. Sign in again to start a workout.' };
    const cached = queryClient.getQueryData<GymSession[]>(gymKeys.sessions(userId));
    const existing = activeWorkout(cached ?? []);
    if (existing) return { ok: true, session: existing, resumed: true };

    const now = clock();
    const session: GymSession = {
      id: newId(),
      localDate: localDateString(now, resolveTimeZone(profile?.timezone)),
      startedAt: now.toISOString(),
      endedAt: null,
      mode: 'manual',
      caloriesKcal: null,
      caloriesSource: null,
    };
    write.mutate({ table: 'workout_sessions', row: sessionToRow(session, userId) });
    putSessions(queryClient, userId, [...(cached ?? []), session], cached);
    return { ok: true, session, resumed: false };
  }, [queryClient, userId, profile?.timezone, write.mutate]);

  const finish = useCallback(
    (sessionId: string): FinishResult => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to finish a workout.' };
      const cached = queryClient.getQueryData<GymSession[]>(gymKeys.sessions(userId));
      const session = cached?.find((s) => s.id === sessionId);
      if (!cached || !session || session.mode !== 'manual' || session.endedAt !== null) {
        return { ok: false, message: 'Workout not found.' };
      }
      const now = clock();
      const history = queryClient.getQueryData<GymSet[]>(gymKeys.history(userId));
      if (history !== undefined && !history.some((s) => s.sessionId === sessionId)) {
        write.mutate({ table: 'workout_sessions', row: sessionToDeleteRow(session, userId, now.toISOString()) });
        putSessions(queryClient, userId, cached.filter((s) => s.id !== sessionId), cached);
        return { ok: true, outcome: 'discarded' };
      }
      // A forgotten workout ends shortly after its last set, not now.
      const staleEnd = staleWorkouts([session], history ?? [], now).close[0]?.endedAt;
      const endedAt = staleEnd ?? new Date(Math.max(now.getTime(), Date.parse(session.startedAt))).toISOString();
      const finished: GymSession = { ...session, endedAt };
      write.mutate({ table: 'workout_sessions', row: sessionToRow(finished, userId) });
      putSessions(queryClient, userId, cached.map((s) => (s.id === sessionId ? finished : s)), cached);
      return { ok: true, outcome: 'finished', session: finished };
    },
    [queryClient, userId, write.mutate],
  );

  const setCalories = useCallback(
    (sessionId: string, kcal: number | null): string | null => {
      if (!userId) return 'You are signed out. Sign in again to save calories.';
      if (kcal !== null) {
        const problem = validateManualCalories(kcal);
        if (problem) return problem;
      }
      const cached = queryClient.getQueryData<GymSession[]>(gymKeys.sessions(userId));
      const session = cached?.find((s) => s.id === sessionId);
      if (!cached || !session) return 'Workout not found.';
      const updated: GymSession = {
        ...session,
        caloriesKcal: kcal,
        caloriesSource: kcal === null ? null : 'manual',
      };
      write.mutate({ table: 'workout_sessions', row: sessionWithCaloriesToRow(updated, userId) });
      putSessions(queryClient, userId, cached.map((s) => (s.id === sessionId ? updated : s)), cached);
      return null;
    },
    [queryClient, userId, write.mutate],
  );

  const closeStale = useCallback((): number => {
    if (!userId) return 0;
    const sessions = queryClient.getQueryData<GymSession[]>(gymKeys.sessions(userId));
    const history = queryClient.getQueryData<GymSet[]>(gymKeys.history(userId));
    if (sessions === undefined || history === undefined) return 0;
    const now = clock();
    const { close, discard } = staleWorkouts(sessions, history, now);
    if (close.length === 0 && discard.length === 0) return 0;
    for (const { session, endedAt } of close) {
      write.mutate({ table: 'workout_sessions', row: sessionToRow({ ...session, endedAt }, userId) });
    }
    for (const session of discard) {
      write.mutate({ table: 'workout_sessions', row: sessionToDeleteRow(session, userId, now.toISOString()) });
    }
    const discarded = new Set(discard.map((s) => s.id));
    const ends = new Map(close.map((c) => [c.session.id, c.endedAt]));
    putSessions(
      queryClient,
      userId,
      sessions.filter((s) => !discarded.has(s.id)).map((s) => (ends.has(s.id) ? { ...s, endedAt: ends.get(s.id)! } : s)),
      sessions,
    );
    return close.length + discard.length;
  }, [queryClient, userId, write.mutate]);

  return useMemo(() => ({ start, finish, setCalories, closeStale }), [start, finish, setCalories, closeStale]);
}
