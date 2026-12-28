import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import {
  exerciseToArchiveRow,
  exerciseToRow,
  regionRows,
  regionWeight,
  validateExerciseForm,
  type RegionSelection,
} from '@/modules/gym/customExercise';
import type { ExerciseRegion } from '@/modules/gym/hooks/useExerciseRegions';
import { gymKeys } from '@/modules/gym/keys';
import { withRegions, type RegionMap } from '@/modules/gym/regionMap';
import type { Region } from '@/modules/gym/regions';
import type { Equipment, Exercise, ExerciseKind } from '@/modules/gym/types';

export type CreateInput = { name: string; equipment: Equipment; kind: ExerciseKind; selection: RegionSelection };
export type UpdateInput = { name: string; equipment: Equipment; selection: RegionSelection };

const toRegions = (selection: RegionSelection): ExerciseRegion[] =>
  (Object.entries(selection) as [Region, NonNullable<RegionSelection[Region]>][]).map(([region, level]) => ({
    region,
    weight: regionWeight(level),
  }));

/** Create, edit and archive the user's own exercises. Parent rows are always written before their region rows. */
export function useCustomExercise(options?: { now?: () => Date }) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const write = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  const putExercises = useCallback(
    (uid: string, updater: (cur: Exercise[]) => Exercise[]) => {
      const key = gymKeys.exercises(uid);
      if (queryClient.getQueryData(key) === undefined) return;
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<Exercise[]>(key, (cur) => cur && updater(cur));
    },
    [queryClient],
  );

  const putRegionMap = useCallback(
    (uid: string, exerciseId: string, selection: RegionSelection) => {
      const key = gymKeys.regionMap(uid);
      if (queryClient.getQueryData(key) === undefined) return;
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<RegionMap>(key, (cur) => cur && withRegions(cur, exerciseId, toRegions(selection)));
    },
    [queryClient],
  );

  const writeRegions = useCallback(
    (exerciseId: string, selection: RegionSelection, existing: readonly ExerciseRegion[], nowIso: string) => {
      for (const row of regionRows(exerciseId, selection, existing, nowIso)) {
        write.mutate({ table: 'exercise_regions', row, onConflict: 'exercise_id,region' });
      }
    },
    [write.mutate],
  );

  const create = useCallback(
    (input: CreateInput): { ok: true; id: string } | { ok: false; message: string } => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to save exercises.' };
      const cached = queryClient.getQueryData<Exercise[]>(gymKeys.exercises(userId));
      const existingNames = (cached ?? []).filter((e) => !e.archived).map((e) => e.name);
      const problem = validateExerciseForm({ name: input.name, selection: input.selection, existingNames });
      if (problem) return { ok: false, message: problem };

      const nowIso = clock().toISOString();
      const exercise: Exercise = {
        id: newId(),
        userId,
        slug: null,
        name: input.name.trim(),
        equipment: input.equipment,
        kind: input.kind,
        archived: false,
      };
      write.mutate({ table: 'exercises', row: exerciseToRow(exercise, userId) });
      writeRegions(exercise.id, input.selection, [], nowIso);
      putExercises(userId, (cur) => [...cur, exercise]);
      putRegionMap(userId, exercise.id, input.selection);
      // A brand-new key (fresh id): no fetch can be in flight, so no cancel is needed.
      queryClient.setQueryData(gymKeys.regions(userId, exercise.id), toRegions(input.selection));
      return { ok: true, id: exercise.id };
    },
    [queryClient, userId, write.mutate, writeRegions, putExercises, putRegionMap],
  );

  const update = useCallback(
    (id: string, input: UpdateInput): { ok: true } | { ok: false; message: string } => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to save exercises.' };
      const cached = queryClient.getQueryData<Exercise[]>(gymKeys.exercises(userId));
      const current = cached?.find((e) => e.id === id);
      if (!current || current.userId === null || current.archived) return { ok: false, message: 'Exercise not found.' };
      const existing = queryClient.getQueryData<ExerciseRegion[]>(gymKeys.regions(userId, id));
      if (existing === undefined) return { ok: false, message: 'Muscle regions are still loading.' };
      const existingNames = (cached ?? []).filter((e) => !e.archived && e.id !== id).map((e) => e.name);
      const problem = validateExerciseForm({ name: input.name, selection: input.selection, existingNames });
      if (problem) return { ok: false, message: problem };

      const nowIso = clock().toISOString();
      const updated: Exercise = { ...current, name: input.name.trim(), equipment: input.equipment };
      write.mutate({ table: 'exercises', row: exerciseToRow(updated, userId) });
      writeRegions(id, input.selection, existing, nowIso);
      putExercises(userId, (cur) => cur.map((e) => (e.id === id ? updated : e)));
      putRegionMap(userId, id, input.selection);
      // The regions cache is known to be loaded here (checked above).
      void queryClient.cancelQueries({ queryKey: gymKeys.regions(userId, id) });
      queryClient.setQueryData(gymKeys.regions(userId, id), toRegions(input.selection));
      return { ok: true };
    },
    [queryClient, userId, write.mutate, writeRegions, putExercises, putRegionMap],
  );

  const archive = useCallback(
    (id: string) => {
      if (!userId) return;
      const current = queryClient.getQueryData<Exercise[]>(gymKeys.exercises(userId))?.find((e) => e.id === id);
      if (!current || current.userId === null) return;
      write.mutate({ table: 'exercises', row: exerciseToArchiveRow(current, userId, clock().toISOString()) });
      putExercises(userId, (cur) => cur.map((e) => (e.id === id ? { ...e, archived: true } : e)));
    },
    [queryClient, userId, write.mutate, putExercises],
  );

  return useMemo(() => ({ create, update, archive }), [create, update, archive]);
}
