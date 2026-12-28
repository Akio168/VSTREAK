import { QueryClient, notifyManager, onlineManager, type Mutation } from '@tanstack/react-query';
import { FILE_WRITE_KEY } from '@/core/offline/files';

const isFileWrite = (mutation: Mutation<unknown, Error, unknown, unknown>) =>
  FILE_WRITE_KEY.every((part, i) => mutation.options.mutationKey?.[i] === part);

/**
 * TanStack Query waits for the resumed writes before it refetches, on reconnect and on return to the app. A photo
 * can take very long or keep retrying, so this resumes uploads like any other write but does not wait for them.
 */
export class AppQueryClient extends QueryClient {
  override resumePausedMutations(): Promise<unknown> {
    if (!onlineManager.isOnline()) return Promise.resolve();
    const paused = this.getMutationCache()
      .getAll()
      .filter((mutation) => mutation.state.isPaused);
    return notifyManager.batch(() =>
      Promise.all(
        paused.map((mutation) => {
          const done = mutation.continue().catch(() => undefined);
          return isFileWrite(mutation) ? undefined : done;
        }),
      ),
    );
  }
}
