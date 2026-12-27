import { useMemo } from 'react';
import { useToday, type ClockOptions } from '@/core/useToday';
import { useMeals } from '@/modules/food/hooks/useMeals';
import { totalsOf, type Totals } from '@/modules/food/totals';
import type { Meal } from '@/modules/food/types';

/** Today's meals and their sum. Null while loading, so nothing is shown as zero too early. */
export function useFoodDay(options?: ClockOptions): { today: string; meals: Meal[]; totals: Totals } | null {
  const { today } = useToday(options);
  const { data } = useMeals(options);
  return useMemo(() => {
    if (today === null || data === undefined) return null;
    const meals = data.filter((meal) => meal.localDate === today);
    return { today, meals, totals: totalsOf(meals.flatMap((meal) => meal.items)) };
  }, [today, data]);
}
