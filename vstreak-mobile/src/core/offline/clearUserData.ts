import type { QueryClient } from '@tanstack/react-query';

/**
 * Called on sign-out so the next person on this phone never sees cached data,
 * and never flushes the previous person's queued writes under their own login.
 */
export async function clearUserData(
  client: QueryClient,
  persister: { removeClient(): void | PromiseLike<void> },
  clearFiles?: () => void | Promise<unknown>,
): Promise<void> {
  client.clear(); // clears the query cache and the mutation cache
  try {
    await persister.removeClient();
  } finally {
    try {
      await clearFiles?.();
    } catch {
      // Files that cannot be removed must not stop the sign-out.
    }
  }
}
