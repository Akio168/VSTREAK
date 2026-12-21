import type { QueryClient } from '@tanstack/react-query';

/**
 * Called on sign-out so the next person on this phone never sees cached data,
 * and never flushes the previous person's queued writes under their own login.
 */
export async function clearUserData(
  client: QueryClient,
  persister: { removeClient(): void | PromiseLike<void> },
): Promise<void> {
  client.clear(); // clears the query cache and the mutation cache
  await persister.removeClient();
}
