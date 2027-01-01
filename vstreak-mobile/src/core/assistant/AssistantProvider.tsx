import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { assistantClient } from '@/core/assistant/client';
import { createTurn, type Turn, type TurnEnv } from '@/core/assistant/turn';
import type { AssistantClient, ModuleAssistant, ModuleTool } from '@/core/assistant/types';
import { useAuth } from '@/core/auth/AuthProvider';

export type AssistantSources = readonly { id: string; assistant: ModuleAssistant }[];

/** What `ToolSources` has loaded, while it is on screen. */
type Live = { ready: boolean; tools: ModuleTool[]; getContext: TurnEnv['getContext'] };

type Session = {
  turn: Turn;
  sources: AssistantSources;
  client: AssistantClient | null;
  live: RefObject<Live | null>;
  /** What the conversation works with. Null while it is not connected or the screen is closed. */
  env: () => TurnEnv | null;
};

const SessionContext = createContext<Session | null>(null);

type Props = { sources: AssistantSources; client?: AssistantClient | null; children: ReactNode };

/** Holds the conversation above the screen, in memory. Each person has their own, gone when they sign out. */
export function AssistantProvider({ sources, client = assistantClient, children }: Props) {
  const userId = useAuth().session?.user.id;
  // By person, so that nobody sees the conversation of another.
  const [held, setHeld] = useState(() => ({ userId, turn: createTurn() }));
  if (held.userId !== userId) setHeld({ userId, turn: createTurn() });
  const { turn } = held;
  const live = useRef<Live | null>(null);
  useEffect(() => () => turn.reset(), [turn]);
  const session = useMemo((): Session => {
    const env = () =>
      client && live.current
        ? { client, getTools: () => live.current?.tools ?? [], getContext: () => live.current!.getContext() }
        : null;
    return { turn, sources, client, live, env };
  }, [turn, sources, client]);
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('The assistant must be used inside <AssistantProvider>');
  return session;
}
