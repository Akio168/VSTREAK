import type { UseQueryResult } from '@tanstack/react-query';
import { useProfile } from '@/core/profile/profile';
import type { ClockOptions } from '@/core/useToday';
import { useXpTotalQuery } from '@/core/xp/useXpTotal';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';

// Paused: the first try failed offline, and the next one waits for the connection.
const stuck = (query: UseQueryResult<unknown>) => query.data === undefined && (query.isError || query.fetchStatus === 'paused');
const stale = (query: UseQueryResult<unknown>) => query.data !== undefined && query.isError;

/**
 * `failed`: something the module needs did not load and has no cached copy. `outdated`: a refresh failed and
 * the cached copy is shown. The profile counts too: the tasks wait for its time zone.
 */
export function useTasksLoad(options?: ClockOptions): { failed: boolean; outdated: boolean; retry: () => void } {
  const queries: UseQueryResult<unknown>[] = [useProfile(), useTaskState(options), useXpTotalQuery()];
  return {
    failed: queries.some(stuck),
    outdated: queries.some(stale),
    // Only these: refetch() would also run a query that is still waiting for the profile.
    retry: () => queries.filter((q) => stuck(q) || stale(q)).forEach((q) => void q.refetch()),
  };
}
