import { useMemo, useSyncExternalStore } from 'react';
import { useSession } from '@/core/assistant/AssistantProvider';
import { useOnline } from '@/core/offline/useOnline';

/** The conversation, and what can be done in it. The actions need `ToolSources` on screen; without it they do nothing. */
export function useAssistant() {
  const { turn, client, live, env } = useSession();
  const online = useOnline();
  const state = useSyncExternalStore(turn.subscribe, turn.getState);

  const actions = useMemo(
    () => ({
      /** False when it was not taken, so that the draft is kept. */
      send: (text: string): boolean => {
        const current = env();
        return !!current && !!live.current?.ready && online && turn.send(text, current) !== null;
      },
      confirm: (callId: string): void => {
        const current = env();
        if (current) void turn.confirm(callId, current);
      },
      cancel: (callId: string): void => {
        const current = env();
        if (current) void turn.cancel(callId, current);
      },
      retry: (): void => {
        const current = env();
        if (current) void turn.retry(current);
      },
      stop: turn.stop,
      undo: turn.undo,
      reset: turn.reset,
    }),
    [turn, live, env, online],
  );

  return { state, connected: client !== null, online, ...actions };
}
