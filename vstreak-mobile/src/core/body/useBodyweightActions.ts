import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { bodyKeys } from '@/core/body/keys';
import { measurementToDeleteRow, measurementToRow } from '@/core/body/mappers';
import type { BodyMeasurement } from '@/core/body/types';
import { validateBodyweightKg } from '@/core/body/validation';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import { useProfile } from '@/core/profile/profile';

export type AddBodyweightResult = { ok: true; measurement: BodyMeasurement } | { ok: false; message: string };

/** Add and soft-delete bodyweight entries. Both update a loaded cache first and write through the offline queue. */
export function useBodyweightActions(options?: { now?: () => Date }) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data: profile } = useProfile();
  const write = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  const cancelFetch = useCallback(
    (uid: string) => {
      if (queryClient.getQueryData(bodyKeys.measurements(uid)) !== undefined) {
        void queryClient.cancelQueries({ queryKey: bodyKeys.measurements(uid) });
      }
    },
    [queryClient],
  );

  const addBodyweight = useCallback(
    (weightKg: number): AddBodyweightResult => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to save your weight.' };
      const problem = validateBodyweightKg(weightKg);
      if (problem) return { ok: false, message: problem };
      const now = clock();
      const measurement: BodyMeasurement = {
        id: newId(),
        measuredAt: now.toISOString(),
        localDate: localDateString(now, resolveTimeZone(profile?.timezone)),
        weightKg,
      };
      write.mutate({ table: 'body_measurements', row: measurementToRow(measurement, userId) });
      cancelFetch(userId);
      queryClient.setQueryData<BodyMeasurement[]>(bodyKeys.measurements(userId), (cur) => cur && [...cur, measurement]);
      return { ok: true, measurement };
    },
    [queryClient, userId, profile?.timezone, write.mutate, cancelFetch],
  );

  const deleteBodyweight = useCallback(
    (measurement: BodyMeasurement) => {
      if (!userId) return;
      write.mutate({
        table: 'body_measurements',
        row: measurementToDeleteRow(measurement, userId, clock().toISOString()),
      });
      cancelFetch(userId);
      queryClient.setQueryData<BodyMeasurement[]>(bodyKeys.measurements(userId), (cur) =>
        cur && cur.filter((m) => m.id !== measurement.id),
      );
    },
    [queryClient, userId, write.mutate, cancelFetch],
  );

  return useMemo(() => ({ addBodyweight, deleteBodyweight }), [addBodyweight, deleteBodyweight]);
}
