import { totalsOf } from '@/modules/food/totals';
import type { Meal } from '@/modules/food/types';

export type Tape = {
  total: number;
  /** Negative when over the target. Null without a target. */
  left: number | null;
  /** One piece per meal, oldest first, as its share of the bar. */
  segments: { meal: Meal; share: number }[];
  /** The part of the bar that nothing fills. */
  free: number;
  /** Where the target lies on the bar, once it has been passed. */
  mark: number | null;
};

/** The day as a bar that is as wide as the target, or as what was eaten when that is more. */
export function dayTape(meals: readonly Meal[], target: number | null): Tape {
  const kcal = (meal: Meal) => totalsOf(meal.items).kcal;
  const total = meals.reduce((sum, meal) => sum + kcal(meal), 0);
  const scale = Math.max(target ?? total, total, 1);
  return {
    total,
    left: target === null ? null : target - total,
    segments: [...meals]
      .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
      .map((meal) => ({ meal, share: kcal(meal) / scale })),
    free: Math.max(0, 1 - total / scale),
    mark: target !== null && total > target ? target / scale : null,
  };
}
