import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { addDays } from '@/core/dates';
import { supabase } from '@/core/supabase/client';
import { fetchAll } from '@/core/supabase/fetchAll';
import { useToday, type ClockOptions } from '@/core/useToday';
import { foodKeys } from '@/modules/food/keys';
import { MEAL_COLUMNS, rowToMeal, type MealRow } from '@/modules/food/mappers';
import type { Meal } from '@/modules/food/types';

// Long enough for "What should I eat?" to have past meals to offer.
const DAYS = 30;

/** The meals of the last 30 days, today included, oldest first. */
export function useMeals(options?: ClockOptions) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { today } = useToday(options);
  const start = today === null ? null : addDays(today, 1 - DAYS);
  return useQuery({
    queryKey: foodKeys.meals(userId),
    enabled: !!userId && start !== null,
    queryFn: async (): Promise<Meal[]> => {
      const rows = await fetchAll<MealRow>((from, to) =>
        supabase
          .from('food_meals')
          .select(MEAL_COLUMNS)
          .is('deleted_at', null)
          .gte('local_date', start!)
          .order('eaten_at')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToMeal);
    },
    // A cached list can be older than the range, for example offline the next day.
    select: (meals) => (start === null ? meals : meals.filter((meal) => meal.localDate >= start)),
  });
}
