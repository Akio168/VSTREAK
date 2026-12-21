import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { useWriteRecord } from '@/core/offline/writes';
import { gymKeys } from '@/modules/gym/keys';
import { setToDeleteRow, setToRow } from '@/modules/gym/mappers';
import type { GymSet } from '@/modules/gym/types';

export type SetChanges = { weightKg: number | null; reps: number; isWarmup: boolean };

/** Edit and delete (soft delete) for an existing set. Both update the cache first and write through the offline queue. */
export function useSetActions(options?: { now?: () => Date }) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const write = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  // Cancel first so an in-flight fetch cannot overwrite the optimistic update; skipped when nothing is cached.
  const cancelHistoryFetch = useCallback(
    (uid: string) => {
      if (queryClient.getQueryData(gymKeys.history(uid)) !== undefined) {
        void queryClient.cancelQueries({ queryKey: gymKeys.history(uid) });
      }
    },
    [queryClient],
  );

  const editSet = useCallback(
    (set: GymSet, changes: SetChanges) => {
      if (!userId) return;
      const updated: GymSet = { ...set, ...changes };
      cancelHistoryFetch(userId);
      queryClient.setQueryData<GymSet[]>(gymKeys.history(userId), (current) =>
        current && current.map((s) => (s.id === set.id ? updated : s)),
      );
      write.mutate({ table: 'gym_sets', row: setToRow(updated, userId) });
    },
    [queryClient, userId, write.mutate, cancelHistoryFetch],
  );

  const deleteSet = useCallback(
    (set: GymSet) => {
      if (!userId) return;
      cancelHistoryFetch(userId);
      queryClient.setQueryData<GymSet[]>(gymKeys.history(userId), (current) =>
        current && current.filter((s) => s.id !== set.id),
      );
      write.mutate({ table: 'gym_sets', row: setToDeleteRow(set, userId, clock().toISOString()) });
    },
    [queryClient, userId, write.mutate, cancelHistoryFetch],
  );

  return useMemo(() => ({ editSet, deleteSet }), [editSet, deleteSet]);
}
