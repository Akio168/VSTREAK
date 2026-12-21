import { useMutationState } from '@tanstack/react-query';
import { WRITE_KEY } from '@/core/offline/writes';

/** `pending` counts unfinished writes; `paused` is how many of them are waiting for a connection. */
export function useSyncStatus(): { pending: number; paused: number } {
  const pausedFlags = useMutationState({
    filters: { mutationKey: WRITE_KEY, status: 'pending' },
    select: (mutation) => mutation.state.isPaused,
  });
  return { pending: pausedFlags.length, paused: pausedFlags.filter(Boolean).length };
}
