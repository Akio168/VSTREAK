import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '@/core/assistant/AssistantProvider';
import { DataNotice } from '@/core/assistant/components/DataNotice';
import { Conversation } from '@/core/assistant/Conversation';
import { acceptNotice, useNoticeAccepted, useOffModules, useReadAloud } from '@/core/assistant/preferences';
import { recognizer } from '@/core/assistant/recognizer';
import { listed } from '@/core/assistant/thread';
import { ToolSources } from '@/core/assistant/ToolSources';
import { useAssistant } from '@/core/assistant/useAssistant';
import { useAuth } from '@/core/auth/AuthProvider';
import { LinkButton } from '@/ui/LinkButton';

/** `titles` are the module titles by id, from the route, since core knows no module. */
export function AssistantScreen({ titles }: { titles: Readonly<Record<string, string>> }) {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const router = useRouter();
  const { sources } = useSession();
  const { state, online, send, stop, confirm, cancel, undo, retry, reset } = useAssistant();
  const userId = useAuth().session?.user.id;
  const accepted = useNoticeAccepted(userId);
  const off = useOffModules(userId);
  const readAloud = useReadAloud(userId);

  if (accepted === undefined) return null;
  // Instead of the tools, so that nothing is loaded or sent before it is accepted.
  if (!accepted) {
    const names = sources.flatMap((s) => titles[s.id] ?? []);
    return (
      <DataNotice
        modules={{ all: listed(names), any: names.join(' or ') }}
        speech={recognizer !== null}
        onContinue={() => acceptNotice(userId!)}
        onNotNow={() => router.back()}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: state.messages.length > 0 ? () => <LinkButton title="New chat" end onPress={reset} /> : undefined,
        }}
      />
      <ToolSources screen={from ?? null}>
        {(tools) => (
          <Conversation
            online={online}
            state={state}
            tools={tools}
            sources={sources}
            off={off ?? []}
            titles={titles}
            readAloud={readAloud === true}
            onSend={send}
            onStop={stop}
            onConfirm={confirm}
            onCancel={cancel}
            onUndo={undo}
            onRetry={retry}
          />
        )}
      </ToolSources>
    </>
  );
}
