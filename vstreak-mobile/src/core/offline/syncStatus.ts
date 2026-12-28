import { useMutationState } from '@tanstack/react-query';
import { WRITE_KEY, type WriteRequest } from '@/core/offline/writes';

/** `pending` counts unfinished writes; `paused` is how many of them are waiting for a connection. */
export function useSyncStatus(): { pending: number; paused: number } {
  const pausedFlags = useMutationState({
    filters: { mutationKey: WRITE_KEY, status: 'pending' },
    select: (mutation) => mutation.state.isPaused,
  });
  return { pending: pausedFlags.length, paused: pausedFlags.filter(Boolean).length };
}

/** The ids of a table's rows whose write is waiting for a connection. */
export function usePendingRowIds(table: string): ReadonlySet<unknown> {
  const waiting = useMutationState({
    filters: { mutationKey: WRITE_KEY, status: 'pending' },
    select: (mutation) => (mutation.state.isPaused ? (mutation.state.variables as WriteRequest) : null),
  });
  return new Set(waiting.flatMap((request) => (request?.table === table ? [request.row.id] : [])));
}
