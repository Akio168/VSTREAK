import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { discardPendingUpload, stageUpload, useUpload } from '@/core/offline/files';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import { discardPhotos } from '@/core/photos/photoCache';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { useProfile } from '@/core/profile/profile';
import type { ClockOptions } from '@/core/useToday';
import { KEEP_PHOTOS, MAX_PHOTOS, PHOTO_BUCKET } from '@/modules/food/config';
import { MAX_NOTE } from '@/modules/food/draft';
import { foodKeys } from '@/modules/food/keys';
import { deletedMealWrite, editedMealWrites, newMealWrites, photoPath } from '@/modules/food/mappers';
import type { FoodItem, Meal } from '@/modules/food/types';

export type AddMealResult = { ok: true; meal: Meal } | { ok: false; message: string };

const localName = (photoId: string) => `${photoId}.jpg`;
const cleanNote = (note: string) => note.trim().slice(0, MAX_NOTE);

/** Copies the photos to where they wait for their upload. One that cannot be copied is left out. */
async function stage(photos: readonly PreparedPhoto[]): Promise<{ id: string }[]> {
  const staged: { id: string }[] = [];
  for (const { id, uri } of photos.slice(0, MAX_PHOTOS)) {
    try {
      await stageUpload(uri, localName(id));
      staged.push({ id });
    } catch {
      // The meal matters more than its picture.
    }
  }
  return staged;
}

/** Add, edit and delete meals. All update a loaded list first and write through the offline queue. */
export function useMealActions(options?: ClockOptions) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data: profile } = useProfile();
  const { mutate: write } = useWriteRecord();
  const { mutate: upload } = useUpload();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  const updateMeals = useCallback(
    (uid: string, change: (meals: Meal[]) => Meal[]) => {
      const queryKey = foodKeys.meals(uid);
      if (queryClient.getQueryData(queryKey) === undefined) return;
      // A fetch that is under way would put the old list back.
      void queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Meal[]>(queryKey, (meals) => meals && change(meals));
    },
    [queryClient],
  );

  /**
   * The prepared copies are deleted once the meal is saved, so the photos cannot be used again afterwards.
   * The caller must not call this twice for the same form.
   */
  const addMeal = useCallback(
    async (input: { note: string; items: FoodItem[]; photos: PreparedPhoto[] }): Promise<AddMealResult> => {
      if (!userId) return { ok: false, message: 'You are signed out. Sign in again to save your meal.' };
      const now = clock();
      const meal: Meal = {
        id: newId(),
        eatenAt: now.toISOString(),
        localDate: localDateString(now, resolveTimeZone(profile?.timezone)),
        note: cleanNote(input.note),
        items: input.items,
        photos: KEEP_PHOTOS ? await stage(input.photos) : [],
      };
      for (const request of newMealWrites(meal, userId)) write(request);
      for (const { id } of meal.photos) upload({ bucket: PHOTO_BUCKET, path: photoPath(userId, id), localName: localName(id) });
      updateMeals(userId, (meals) => [...meals, meal]);
      discardPhotos(input.photos);
      return { ok: true, meal };
    },
    [userId, profile?.timezone, write, upload, updateMeals],
  );

  const editMeal = useCallback(
    (before: Meal, changes: { note: string; items: FoodItem[] }) => {
      if (!userId) return;
      const after: Meal = { ...before, note: cleanNote(changes.note), items: changes.items };
      for (const request of editedMealWrites(before, after, userId, clock().toISOString())) write(request);
      updateMeals(userId, (meals) => meals.map((meal) => (meal.id === after.id ? after : meal)));
    },
    [userId, write, updateMeals],
  );

  const deleteMeal = useCallback(
    (meal: Meal) => {
      if (!userId) return;
      write(deletedMealWrite(meal, userId, clock().toISOString()));
      // Uploaded files are removed by `usePhotoCleanup`.
      for (const { id } of meal.photos) discardPendingUpload(localName(id));
      updateMeals(userId, (meals) => meals.filter((m) => m.id !== meal.id));
    },
    [userId, write, updateMeals],
  );

  return useMemo(() => ({ addMeal, editMeal, deleteMeal }), [addMeal, editMeal, deleteMeal]);
}
