import {
  MEAL_COLUMNS,
  deletedMealWrite,
  editedMealWrites,
  newMealWrites,
  photoPath,
  removedPhotoWrite,
  rowToMeal,
  rowToSettings,
  type MealRow,
} from '@/modules/food/mappers';
import type { FoodItem, Meal } from '@/modules/food/types';

const item = (id: string, over: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: id,
  portion: '1 bowl',
  kcal: 100,
  proteinG: null,
  carbsG: 2,
  fatG: 3,
  isEstimate: true,
  ...over,
});
const meal: Meal = {
  id: 'm',
  eatenAt: '2026-12-28T12:00:00.000Z',
  localDate: '2026-12-28',
  note: 'oil',
  items: [item('a'), item('b')],
  photos: [{ id: 'p1' }, { id: 'p2' }],
};
const mealRow = { id: 'm', user_id: 'u', eaten_at: meal.eatenAt, local_date: '2026-12-28', note: 'oil' };
const itemRow = (id: string, position: number) => ({
  id,
  user_id: 'u',
  meal_id: 'm',
  position,
  name: id,
  portion: '1 bowl',
  kcal: 100,
  protein_g: null,
  carbs_g: 2,
  fat_g: 3,
  is_estimate: true,
});
const now = '2026-12-28T13:00:00.000Z';

test('a row becomes a meal without deleted foods and photos, in order', () => {
  const stored = (id: string, position: number, deleted_at: string | null) => ({ ...itemRow(id, position), deleted_at });
  const row: MealRow = {
    id: 'm',
    eaten_at: meal.eatenAt,
    local_date: meal.localDate,
    note: 'oil',
    food_items: [stored('b', 1, null), stored('gone', 0, now), stored('a', 0, null)],
    food_photos: [
      { id: 'p2', position: 1, deleted_at: null },
      { id: 'old', position: 2, deleted_at: now },
      { id: 'p1', position: 0, deleted_at: null },
    ],
  };
  expect(rowToMeal(row)).toEqual(meal);
});

test('reads every column that the mapping needs', () => {
  for (const column of ['eaten_at', 'local_date', 'note', 'position', 'is_estimate', 'deleted_at', 'food_items', 'food_photos']) {
    expect(MEAL_COLUMNS).toContain(column);
  }
});

test('a new meal is written before its foods and photos, each with the owner', () => {
  expect(newMealWrites(meal, 'u')).toEqual([
    { table: 'food_meals', row: mealRow },
    { table: 'food_items', row: itemRow('a', 0) },
    { table: 'food_items', row: itemRow('b', 1) },
    { table: 'food_photos', row: { id: 'p1', user_id: 'u', meal_id: 'm', position: 0 } },
    { table: 'food_photos', row: { id: 'p2', user_id: 'u', meal_id: 'm', position: 1 } },
  ]);
});

test('editing writes the note and the foods, and marks a removed food as deleted', () => {
  const after: Meal = { ...meal, note: 'butter', items: [item('b'), item('c')] };
  expect(editedMealWrites(meal, after, 'u', now)).toEqual([
    { table: 'food_meals', row: { ...mealRow, note: 'butter' } },
    { table: 'food_items', row: itemRow('b', 0) },
    { table: 'food_items', row: itemRow('c', 1) },
    { table: 'food_items', row: { ...itemRow('a', 0), deleted_at: now } },
  ]);
});

test('deleting a meal writes all required columns', () => {
  expect(deletedMealWrite(meal, 'u', now)).toEqual({ table: 'food_meals', row: { ...mealRow, deleted_at: now } });
});

test('a removed photo is marked with all required columns', () => {
  expect(removedPhotoWrite({ id: 'p1', meal_id: 'm', position: 0 }, 'u', now)).toEqual({
    table: 'food_photos',
    row: { id: 'p1', user_id: 'u', meal_id: 'm', position: 0, deleted_at: now },
  });
});

test('a photo lives in the folder of its owner', () => {
  expect(photoPath('u', 'p1')).toBe('u/p1.jpg');
});

test('settings without a row are all null', () => {
  expect(rowToSettings(null)).toEqual({ kcalTarget: null, proteinTargetG: null, photoConsentAt: null });
  expect(rowToSettings({ kcal_target: 2000, protein_target_g: null, photo_consent_at: now })).toEqual({
    kcalTarget: 2000,
    proteinTargetG: null,
    photoConsentAt: now,
  });
});
