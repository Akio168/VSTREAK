// The mic and reading aloud, for as long as the screen is open. Leaving it, signing out or the app going to the
// background ends both.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { createDictation, type DictationStatus } from '@/core/assistant/dictation';
import { createReader } from '@/core/assistant/reader';
import { recognizer } from '@/core/assistant/recognizer';
import { speaker } from '@/core/assistant/speaker';

const MESSAGES: Record<DictationStatus, string | null> = {
  idle: null,
  listening: null,
  nothing: 'Didn’t catch that. Tap the mic to try again.',
  askable: 'Speaking needs the microphone. Typing still works.',
  denied: 'Microphone is off for VSTREAK. Typing still works.',
  unavailable: 'This phone can’t turn speech into text. You can still type.',
};

const never = () => () => {};

function usable(): boolean {
  try {
    return !!recognizer?.available();
  } catch {
    return false;
  }
}

/** How the mic looks. */
type Mic = 'idle' | 'listening' | 'off';

export function useDictation() {
  const [dictation] = useState(() => (recognizer ? createDictation(recognizer) : null));
  const [available] = useState(usable);
  const status = useSyncExternalStore(dictation?.subscribe ?? never, () => dictation?.getState() ?? 'idle');

  useEffect(() => {
    if (!dictation) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') dictation.background();
      if (state === 'active') void dictation.recheck();
    });
    return () => {
      subscription.remove();
      dictation.abort();
    };
  }, [dictation]);

  const actions = useMemo(
    () => ({
      start: (draft: string, onWords: (text: string) => void) => void dictation?.start(draft, onWords),
      finish: () => dictation?.finish(),
      abort: () => dictation?.abort(),
    }),
    [dictation],
  );

  const off = !available || status === 'askable' || status === 'denied' || status === 'unavailable';
  const mic: Mic | undefined = !dictation ? undefined : status === 'listening' ? 'listening' : off ? 'off' : 'idle';
  return { status, mic, message: MESSAGES[status], ...actions };
}

/** Undefined until the phone has said. */
function useScreenReader(): boolean | undefined {
  const [on, setOn] = useState<boolean>();
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (value) => active && setOn(value),
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return on;
}

/** `say` is silent while it is switched off, where there is no voice, and unless no screen reader is on for certain. */
export function useReader(on: boolean) {
  const [reader] = useState(() => (speaker ? createReader(speaker) : null));
  const screenReader = useScreenReader();
  const reading = useSyncExternalStore(reader?.subscribe ?? never, () => reader?.getState() ?? false);
  const allowed = on && screenReader === false;

  useEffect(() => {
    if (!reader) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') reader.stop();
    });
    return () => {
      subscription.remove();
      reader.stop();
    };
  }, [reader]);
  useEffect(() => {
    if (!allowed) reader?.stop();
  }, [allowed, reader]);

  const stop = useMemo(() => () => reader?.stop(), [reader]);
  return { reading, stop, say: (text: string) => (allowed ? reader?.say(text) : undefined) };
}
