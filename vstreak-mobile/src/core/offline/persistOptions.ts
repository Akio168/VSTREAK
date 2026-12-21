import type { Mutation } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { WRITE_KEY } from '@/core/offline/writes';

/** The parts of a NetInfo state that decide whether writes can go out. */
export type ConnectivityState = { isConnected: boolean | null; isInternetReachable: boolean | null | undefined };

/** Wi-Fi without internet counts as offline, so writes pause instead of failing. An unknown reachability is trusted. */
export function isOnline(state: ConnectivityState): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

const isWriteKey = (key: readonly unknown[] | undefined) => key?.[0] === WRITE_KEY[0];

/**
 * Persist every pending write, not only paused ones. The default keeps paused mutations only, so a write that was
 * running or in retry backoff when the app was killed would be lost, and its dependent set write could replay
 * before its session write.
 */
export function shouldPersistMutation(mutation: Mutation): boolean {
  return mutation.state.isPaused || (isWriteKey(mutation.options.mutationKey) && mutation.state.status === 'pending');
}

/** Marks pending writes as paused in a copy of the snapshot, so resumePausedMutations picks them up after a restore. */
export function markPendingWritesPaused(persisted: PersistedClient): PersistedClient {
  return {
    ...persisted,
    clientState: {
      ...persisted.clientState,
      mutations: persisted.clientState.mutations.map((m) =>
        isWriteKey(m.mutationKey) && m.state.status === 'pending' ? { ...m, state: { ...m.state, isPaused: true } } : m,
      ),
    },
  };
}

export const serializePersistedClient = (persisted: PersistedClient): string => JSON.stringify(markPendingWritesPaused(persisted));
