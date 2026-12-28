import type { UseQueryResult } from '@tanstack/react-query';
import { useProfile } from '@/core/profile/profile';
import type { ClockOptions } from '@/core/useToday';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import { useMeals } from '@/modules/food/hooks/useMeals';

// Paused: the first try failed offline, and the next one waits for the connection.
const stuck = (query: UseQueryResult<unknown>) => query.data === undefined && (query.isError || query.fetchStatus === 'paused');

/**
 * Whether something the food section needs did not load and has no cached copy, and a way to try it again.
 * The profile counts too: the meals wait for its time zone.
 */
export function useFoodLoad(options?: ClockOptions): { failed: boolean; retry: () => void } {
  const queries: UseQueryResult<unknown>[] = [useProfile(), useMeals(options), useFoodSettings()];
  const stuckQueries = queries.filter(stuck);
  return {
    failed: stuckQueries.length > 0,
    // Only these: refetch() would also run a query that is still waiting for the profile.
    retry: () => stuckQueries.forEach((query) => void query.refetch()),
  };
}
