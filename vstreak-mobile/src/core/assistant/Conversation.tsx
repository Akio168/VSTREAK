import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AssistantSources } from '@/core/assistant/AssistantProvider';
import { AskCard } from '@/core/assistant/components/AskCard';
import { Composer } from '@/core/assistant/components/Composer';
import { MessageBubble } from '@/core/assistant/components/MessageBubble';
import { Intro, Status, Trouble } from '@/core/assistant/components/Notice';
import { ResultCard } from '@/core/assistant/components/ResultCard';
import { Suggestions } from '@/core/assistant/components/Suggestions';
import { listed, spoken, thread, workingText, type TitlesOf } from '@/core/assistant/thread';
import type { Tools } from '@/core/assistant/ToolSources';
import type { TurnState } from '@/core/assistant/turn';
import { createStyles, theme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';
import { useScreenEdges } from '@/ui/useScreenEdges';

export type ConversationProps = {
  online: boolean;
  state: TurnState;
  tools: Tools;
  sources: AssistantSources;
  /** The ids of the modules that are switched off. */
  off: readonly string[];
  /** Module titles by id. */
  titles: Readonly<Record<string, string>>;
  /** False when it was not taken, so that the draft is kept. */
  onSend: (text: string) => boolean;
  onStop: () => void;
  onConfirm: (callId: string) => void;
  onCancel: (callId: string) => void;
  onUndo: (callId: string) => void;
  onRetry: () => void;
};

// This close to the end counts as reading the newest message.
const NEAR_END = 80;

/** Says what appears or changes while the screen is open; what was already there when it opened is not repeated. */
function useAnnounce(lines: { key: string; text: string }[]) {
  // What was on screen last time, so that an error that comes back is said again.
  const said = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = said.current;
    said.current = new Set(
      lines.map(({ key, text }) => {
        const id = `${key}\n${text}`;
        if (before && !before.has(id)) AccessibilityInfo.announceForAccessibility(text);
        return id;
      }),
    );
  });
}

/** Everything under the assistant's header, from its props alone. */
export function Conversation(props: ConversationProps) {
  const { online, state, tools, sources, off, titles } = props;
  const on = sources.filter(({ id }) => !off.includes(id));
  const namesOf = (list: AssistantSources) => listed(list.flatMap((s) => titles[s.id] ?? []));
  const styles = useStyles();
  const edges = useScreenEdges();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const { height: windowHeight } = useWindowDimensions();
  const [height, setHeight] = useState(windowHeight);
  const reduce = useReduceMotion();
  const [draft, setDraft] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const pinned = useRef(true);
  const viewport = useRef(0);

  const titlesOf: TitlesOf = (names) => [
    ...new Set(names.flatMap((name) => titles[tools.tools.find((t) => t.name === name)?.module ?? ''] ?? [])),
  ];
  const items = thread(state, titlesOf);
  const started = state.messages.length > 0;
  // Cleared by New chat.
  const [wasStarted, setWasStarted] = useState(started);
  if (wasStarted !== started) {
    setWasStarted(started);
    if (!started) setDraft('');
  }

  const failure =
    state.failure === null
      ? null
      : state.failure === 'limit'
        ? 'You have reached today’s limit. Try again tomorrow.'
        : 'Couldn’t get an answer.';
  const loadFailure = !tools.ready && tools.failed ? 'Couldn’t load your data.' : null;
  const canSend = tools.ready && online;

  useAnnounce([
    ...items.flatMap((item) => {
      const text = spoken(item);
      return text ? [{ key: item.key, text }] : [];
    }),
    ...(failure ? [{ key: `failure:${state.messages.length}`, text: failure }] : []),
    ...(loadFailure ? [{ key: 'load', text: loadFailure }] : []),
  ]);

  const follow = () => {
    // Only a conversation: the rows to start from are read from the top.
    if (started && pinned.current) scroll.current?.scrollToEnd({ animated: reduce === false });
  };
  const onScroll = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
    pinned.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - NEAR_END;
  };
  const send = (text: string) => {
    pinned.current = true;
    return props.onSend(text);
  };

  const body = () => (
    <>
      {!started && tools.ready ? (
        <>
          {on.length > 0 ? (
            <Intro title="What can I help with?" text={`It can read and change your ${namesOf(on).toLowerCase()}.`} />
          ) : (
            <Intro
              title={`${namesOf(sources)} are off`}
              text="The assistant can still chat, but cannot read or change anything. Turn them on in Settings."
            />
          )}
          {on.length > 0 ? (
            <Suggestions
              disabled={!canSend}
              items={on.flatMap(({ assistant }) =>
                assistant.suggestions.map((text) => ({ icon: assistant.icon, title: text, onPress: () => void send(text) })),
              )}
            />
          ) : null}
        </>
      ) : null}
      {items.map((item) => {
        if (item.kind === 'person') return <MessageBubble key={item.key} from="person" text={item.text} />;
        if (item.kind === 'answer') {
          return <MessageBubble key={item.key} from="assistant" text={item.text} used={item.used} />;
        }
        if (item.kind === 'ask') {
          return (
            <AskCard
              key={item.key}
              {...item.question}
              disabled={item.stale}
              onConfirm={() => props.onConfirm(item.callId)}
              onCancel={() => props.onCancel(item.callId)}
            />
          );
        }
        return (
          <ResultCard
            key={item.key}
            card={item.card}
            onUndo={item.undo ? () => props.onUndo(item.callId) : undefined}
            outcome={item.outcome}
            note={item.note}
          />
        );
      })}
      {state.status === 'working' ? <Status busy text={workingText(state.messages, titlesOf)} /> : null}
      {failure ? <Trouble text={failure} retry={state.canRetry && tools.ready ? props.onRetry : undefined} /> : null}
      {loadFailure ? <Trouble text={loadFailure} retry={tools.retry} /> : null}
      {!tools.ready && !tools.failed ? <Status busy text="Loading your data…" /> : null}
      {online ? null : <Status text="You are offline. The assistant needs a connection." />}
    </>
  );

  return (
    <SafeAreaView style={styles.root} edges={edges} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {/* On iOS this is a sheet that starts below the top of the window: all above it is what the window has more. */}
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? windowHeight - height : headerHeight}
        style={styles.fill}
      >
        <ScrollView
          ref={scroll}
          contentContainerStyle={[styles.content, started && styles.end]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          scrollEventThrottle={32}
          onScroll={onScroll}
          onContentSizeChange={follow}
          // The keyboard and a growing composer take height from the list.
          onLayout={(e) => {
            const next = e.nativeEvent.layout.height;
            if (next < viewport.current) follow();
            viewport.current = next;
          }}
        >
          {body()}
        </ScrollView>
        <Composer
          value={draft}
          onChangeText={setDraft}
          onSend={() => {
            if (send(draft)) setDraft('');
          }}
          working={state.status === 'working'}
          onStop={props.onStop}
          canSend={canSend}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { paddingHorizontal: theme.spacing.gutter, paddingVertical: theme.spacing.md, gap: theme.spacing.md },
  // A short conversation sits above the composer.
  end: { flexGrow: 1, justifyContent: 'flex-end' },
}));
