import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '@/core/assistant/AssistantProvider';
import { Conversation } from '@/core/assistant/Conversation';
import { ToolSources } from '@/core/assistant/ToolSources';
import { useAssistant } from '@/core/assistant/useAssistant';
import { href } from '@/core/href';
import { LinkButton } from '@/ui/LinkButton';

/** `titles` are the module titles by id, from the route, since core knows no module. */
export function AssistantScreen({ titles }: { titles: Readonly<Record<string, string>> }) {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const router = useRouter();
  const { sources } = useSession();
  const { state, connected, online, send, stop, confirm, cancel, undo, retry, reset } = useAssistant();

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
            connected={connected}
            online={online}
            state={state}
            tools={tools}
            sources={sources}
            titles={titles}
            onSend={send}
            onStop={stop}
            onConfirm={confirm}
            onCancel={cancel}
            onUndo={undo}
            onRetry={retry}
            // Closes the assistant and opens the form over its tab, in the tabs that are already there.
            onStart={(route) => router.dismissTo(href(route), { withAnchor: true })}
          />
        )}
      </ToolSources>
    </>
  );
}
