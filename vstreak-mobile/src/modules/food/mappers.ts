import type { WriteRequest } from '@/core/offline/writes';
import type { FoodItem, FoodSettings, Meal } from '@/modules/food/types';

export const MEAL_COLUMNS =
  'id,eaten_at,local_date,note,food_items(id,position,name,portion,kcal,protein_g,carbs_g,fat_g,is_estimate,deleted_at),food_photos(id,position,deleted_at)';

type ItemRow = {
  id: string;
  position: number;
  name: string;
  portion: string;
  kcal: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_estimate: boolean;
  deleted_at: string | null;
};

export type MealRow = {
  id: string;
  eaten_at: string;
  local_date: string;
  note: string;
  food_items: ItemRow[];
  food_photos: { id: string; position: number; deleted_at: string | null }[];
};

const current = <T extends { position: number; deleted_at: string | null }>(rows: readonly T[]): T[] =>
  rows.filter((r) => r.deleted_at === null).sort((a, b) => a.position - b.position);

export const rowToMeal = (r: MealRow): Meal => ({
  id: r.id,
  eatenAt: r.eaten_at,
  localDate: r.local_date,
  note: r.note,
  items: current(r.food_items).map((i) => ({
    id: i.id,
    name: i.name,
    portion: i.portion,
    kcal: i.kcal,
    proteinG: i.protein_g,
    carbsG: i.carbs_g,
    fatG: i.fat_g,
    isEstimate: i.is_estimate,
  })),
  photos: current(r.food_photos).map(({ id }) => ({ id })),
});

// Every NOT NULL column is included, because Postgres checks them on the proposed row even for an update.
const mealRow = (meal: Meal, userId: string) => ({
  id: meal.id,
  user_id: userId,
  eaten_at: meal.eatenAt,
  local_date: meal.localDate,
  note: meal.note,
});

const itemRow = (item: FoodItem, position: number, mealId: string, userId: string) => ({
  id: item.id,
  user_id: userId,
  meal_id: mealId,
  position,
  name: item.name,
  portion: item.portion,
  kcal: item.kcal,
  protein_g: item.proteinG,
  carbs_g: item.carbsG,
  fat_g: item.fatG,
  is_estimate: item.isEstimate,
});

/** The meal first: its foods and photos refer to it. */
export function newMealWrites(meal: Meal, userId: string): WriteRequest[] {
  return [
    { table: 'food_meals', row: mealRow(meal, userId) },
    ...meal.items.map((item, i) => ({ table: 'food_items', row: itemRow(item, i, meal.id, userId) })),
    ...meal.photos.map(({ id }, i) => ({ table: 'food_photos', row: { id, user_id: userId, meal_id: meal.id, position: i } })),
  ];
}

/** Photos cannot be changed after saving, so only the note and the foods are written. */
export function editedMealWrites(before: Meal, after: Meal, userId: string, now: string): WriteRequest[] {
  const kept = new Set(after.items.map((i) => i.id));
  return [
    { table: 'food_meals', row: mealRow(after, userId) },
    ...after.items.map((item, i) => ({ table: 'food_items', row: itemRow(item, i, after.id, userId) })),
    ...before.items.flatMap((item, i) =>
      kept.has(item.id) ? [] : [{ table: 'food_items', row: { ...itemRow(item, i, before.id, userId), deleted_at: now } }],
    ),
  ];
}

/** Its foods are only reached through it, so their rows can stay. Its photos are cleaned up by `usePhotoCleanup`. */
export const deletedMealWrite = (meal: Meal, userId: string, now: string): WriteRequest => ({
  table: 'food_meals',
  row: { ...mealRow(meal, userId), deleted_at: now },
});

/** Marks a photo whose file has been removed from storage. */
export const removedPhotoWrite = (photo: { id: string; meal_id: string; position: number }, userId: string, now: string): WriteRequest => ({
  table: 'food_photos',
  row: { id: photo.id, user_id: userId, meal_id: photo.meal_id, position: photo.position, deleted_at: now },
});

export const photoPath = (userId: string, photoId: string) => `${userId}/${photoId}.jpg`;

export type SettingsRow = { kcal_target: number | null; protein_target_g: number | null; photo_consent_at: string | null };

export const rowToSettings = (r: SettingsRow | null): FoodSettings => ({
  kcalTarget: r?.kcal_target ?? null,
  proteinTargetG: r?.protein_target_g ?? null,
  photoConsentAt: r?.photo_consent_at ?? null,
});
