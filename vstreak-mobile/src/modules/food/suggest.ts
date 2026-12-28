import { newId } from '@/core/offline/ids';
import { mealName } from '@/modules/food/describe';
import { progressOf, totalsOf } from '@/modules/food/totals';
import type { FoodItem, Meal } from '@/modules/food/types';

const LIMIT = 3;

/** `grams` is null when nothing eaten has a protein value. `atMost`: some foods have none, so less may be left. */
export type ProteinLeft = { grams: number | null; atMost: boolean };

export type Suggestion = {
  meal: Meal;
  name: string;
  kcal: number;
  /** Null when no food in the meal has a value. */
  protein: number | null;
  /** True when only some foods have a value, so `protein` is too low. */
  partial: boolean;
  kcalAfter: number;
  proteinAfter: ProteinLeft | null;
};

const proteinOf = (items: readonly FoodItem[]) =>
  items.every((item) => item.proteinG === null) ? null : totalsOf(items).proteinG;
const missesProtein = (items: readonly FoodItem[]) => items.some((item) => item.proteinG === null);

const sameMealKey = (meal: Meal) =>
  JSON.stringify(meal.items.map((item) => item.name.trim().toLowerCase()).sort());

const density = (s: Suggestion) => (s.protein === null ? -1 : s.protein / s.kcal);

/**
 * Up to three logged meals that fit in today's remaining calories, the most protein per calorie first.
 * `known` is how many different meals there are to choose from, fitting or not.
 */
export function suggestMeals(
  history: readonly Meal[],
  today: string,
  targets: { kcalTarget: number; proteinTargetG: number | null },
) {
  const eaten = history.filter((meal) => meal.localDate === today).flatMap((meal) => meal.items);
  const { left: kcal, over } = progressOf(totalsOf(eaten).kcal, targets.kcalTarget);

  let protein: ProteinLeft | null = null;
  if (targets.proteinTargetG !== null) {
    const unknown = eaten.length > 0 && proteinOf(eaten) === null;
    protein = unknown
      ? { grams: null, atMost: false }
      : { grams: progressOf(totalsOf(eaten).proteinG, targets.proteinTargetG).left, atMost: missesProtein(eaten) };
  }

  // Newest first, so that the latest of each meal that fits is the one kept.
  const usable = history
    .filter((meal) => totalsOf(meal.items).kcal > 0)
    .sort((a, b) => b.eatenAt.localeCompare(a.eatenAt) || a.id.localeCompare(b.id));
  const fitting = new Map<string, Suggestion>();
  for (const meal of usable) {
    const key = sameMealKey(meal);
    const total = totalsOf(meal.items).kcal;
    if (total > kcal || fitting.has(key)) continue;
    const grams = proteinOf(meal.items);
    const partial = grams !== null && missesProtein(meal.items);
    fitting.set(key, {
      meal,
      name: mealName(meal.items),
      kcal: total,
      protein: grams,
      partial,
      kcalAfter: kcal - total,
      proteinAfter:
        protein === null || protein.grams === null
          ? protein
          : { grams: Math.max(0, protein.grams - (grams ?? 0)), atMost: protein.atMost || missesProtein(meal.items) },
    });
  }

  return {
    left: { kcal, over, protein },
    known: new Set(usable.map(sameMealKey)).size,
    // The sort is stable, so equal meals stay newest first.
    suggestions: [...fitting.values()].sort((a, b) => density(b) - density(a)).slice(0, LIMIT),
  };
}

/** The same foods as a new meal. New ids, or saving it would move the original's foods over to the copy. */
export function copyOf(meal: Meal): { note: string; items: FoodItem[]; photos: [] } {
  return { note: meal.note, items: meal.items.map((item) => ({ ...item, id: newId() })), photos: [] };
}
