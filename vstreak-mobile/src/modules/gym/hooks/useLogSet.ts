import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import { useProfile } from '@/core/profile/profile';
import { gymKeys } from '@/modules/gym/keys';
import { sessionToRow, setToRow } from '@/modules/gym/mappers';
import { analyzeExercise, type SetAnalysis } from '@/modules/gym/pr';
import { extendAutoSession, lastSetTimes, newAutoSession, pickSession } from '@/modules/gym/sessions';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';
import { validateSetInput } from '@/modules/gym/validation';

export type LogSetInput = { exercise: Exercise; weightKg: number | null; reps: number; isWarmup: boolean };
export type LogSetResult = { ok: false; message: string } | { ok: true; set: GymSet; analysis: SetAnalysis | null };

/**
 * Returns a function that logs a set: it picks or creates the session, writes the session then the set
 * through the offline queue, updates the caches immediately, and reports any PRs the set earned.
 */
export function useLogSet(options?: { now?: () => Date }): (input: LogSetInput) => LogSetResult {
  const queryClient = useQueryClient();
  const { session: auth } = useAuth();
  const { data: profile } = useProfile();
  const write = useWriteRecord();
  const userId = auth?.user.id;
  const clock = options?.now ?? (() => new Date());

  return useCallback(
    (input: LogSetInput): LogSetResult => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to log sets.' };
      const problem = validateSetInput(input.exercise.kind, input.weightKg, input.reps);
      if (problem) return { ok: false, message: problem };

      const now = clock();
      const nowIso = now.toISOString();
      const localDate = localDateString(now, resolveTimeZone(profile?.timezone));

      const history = queryClient.getQueryData<GymSet[]>(gymKeys.history(userId));
      const cachedSessions = queryClient.getQueryData<GymSession[]>(gymKeys.sessions(userId));
      const sessionsCached = cachedSessions !== undefined;
      const sessions = cachedSessions ?? [];

      // Pick or create the session, and write it before the set so the set's policy check can see it.
      const picked = pickSession(sessions, lastSetTimes(history ?? []), now);
      let target: GymSession;
      let nextSessions: GymSession[];
      if (picked) {
        target = extendAutoSession(picked, nowIso);
        nextSessions = sessions.map((s) => (s.id === target.id ? target : s));
        if (target !== picked) write.mutate({ table: 'workout_sessions', row: sessionToRow(target, userId) });
      } else {
        target = newAutoSession(newId(), now, localDate);
        nextSessions = [...sessions, target];
        write.mutate({ table: 'workout_sessions', row: sessionToRow(target, userId) });
      }
      // Cancel before writing so an in-flight fetch cannot overwrite the optimistic update. Only when cached:
      // cancelling an initial load would abort it.
      if (sessionsCached) void queryClient.cancelQueries({ queryKey: gymKeys.sessions(userId) });
      queryClient.setQueryData(gymKeys.sessions(userId), nextSessions);

      const set: GymSet = {
        id: newId(),
        sessionId: target.id,
        exerciseId: input.exercise.id,
        weightKg: input.weightKg,
        reps: input.reps,
        isWarmup: input.isWarmup,
        performedAt: nowIso,
        localDate,
        createdAt: nowIso,
      };
      write.mutate({ table: 'gym_sets', row: setToRow(set, userId) });
      if (history !== undefined) void queryClient.cancelQueries({ queryKey: gymKeys.history(userId) });
      queryClient.setQueryData<GymSet[]>(gymKeys.history(userId), (cur) => cur && [...cur, set]);

      const analysis =
        history === undefined
          ? null
          : (analyzeExercise(input.exercise.kind, [...history.filter((s) => s.exerciseId === input.exercise.id), set]).find(
              (a) => a.setId === set.id,
            ) ?? null);

      return { ok: true, set, analysis };
    },
    [queryClient, userId, profile?.timezone, write.mutate],
  );
}
