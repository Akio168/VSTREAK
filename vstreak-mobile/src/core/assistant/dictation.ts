// One recording at a time, and what became of it, without React.
import type { Recognizer } from '@/core/assistant/recognizer';
import { MAX_TEXT } from '@/core/assistant/turn';

/** `nothing` is nothing heard; `askable` and `denied` are about the microphone. */
export type DictationStatus = 'idle' | 'listening' | 'nothing' | 'askable' | 'denied' | 'unavailable';

// English (Singapore), or another English if the phone lacks it.
const LANGUAGES = ['en-SG', 'en-GB', 'en-US'];

const join = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ');

export function createDictation(recognizer: Recognizer) {
  const listeners = new Set<() => void>();
  let status: DictationStatus = 'idle';
  /** Changes on every abort, so that a start that waits for the phone's question gives up. */
  let generation = 0;
  let asking = false;
  /** Stops listening to the phone. Set while a recording is under way. */
  let forget: (() => void) | null = null;
  /** The phone has said that this recording has started. */
  let started = false;

  const set = (next: DictationStatus) => {
    if (status === next) return;
    status = next;
    listeners.forEach((listener) => listener());
  };

  const release = () => {
    forget?.();
    forget = null;
  };

  const abort = () => {
    generation++;
    asking = false;
    if (forget) {
      release();
      recognizer.abort();
    }
    set('idle');
  };

  const record = (draft: string, onWords: (text: string) => void, language: number) => {
    let heard = '';
    let any = false;
    let failure: string | null = null;
    started = false;

    forget = recognizer.listen({
      start: () => (started = true),
      result: (transcript, isFinal) => {
        // Before the start it is left over from the recording before.
        if (!started || transcript.trim() === '') return;
        any = true;
        onWords(join(draft, join(heard, transcript)).slice(0, MAX_TEXT));
        if (isFinal) heard = join(heard, transcript);
      },
      error: (code) => {
        // `aborted` is ours, and late.
        if (code !== 'aborted') failure = code;
      },
      end: () => {
        // A recording that fails may end without having started. One that only ends is the one before.
        if (!started && !failure) return;
        release();
        if (failure === 'language-not-supported') {
          if (language + 1 < LANGUAGES.length) return record(draft, onWords, language + 1);
          return set('unavailable');
        }
        if (failure === 'service-not-allowed') return set('unavailable');
        if (failure === 'not-allowed') return void refused();
        set(any ? 'idle' : 'nothing');
      },
    });
    set('listening');
    try {
      recognizer.start(LANGUAGES[language]);
    } catch {
      release();
      set('unavailable');
    }
  };

  /** The phone said no after all. */
  const refused = async () => {
    const mine = generation;
    const permission = await recognizer.permission().catch(() => null);
    if (mine !== generation) return;
    set(permission === 'askable' || permission === 'denied' ? permission : 'unavailable');
  };

  return {
    getState: () => status,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Asks for the microphone if it must. The words are added to `draft`. */
    start: async (draft: string, onWords: (text: string) => void): Promise<void> => {
      if (asking || forget) return;
      const mine = generation;
      let permission;
      try {
        if (!recognizer.available()) return set('unavailable');
        asking = true;
        permission = await recognizer.ask();
      } catch {
        permission = null;
      }
      if (mine !== generation) return;
      asking = false;
      if (permission !== 'granted') return set(permission ?? 'unavailable');
      record(draft, onWords, 0);
    },

    /** The person is done speaking: the words still come. */
    finish: (): void => {
      if (!forget) return;
      // Before it has started there is nothing to hear, and the phone would not say that it ended.
      if (started) recognizer.stop();
      else abort();
    },

    /** Ends at once, takes no more words and clears the message. */
    abort,

    /** The phone's own question also puts the app in the background, so only a recording is ended. */
    background: (): void => {
      if (forget) abort();
    },

    /** After the app is back, perhaps from the phone's settings. */
    recheck: async (): Promise<void> => {
      if (status !== 'askable' && status !== 'denied') return;
      const permission = await recognizer.permission().catch(() => null);
      if (permission === 'granted' && (status === 'askable' || status === 'denied')) set('idle');
    },
  };
}

export type Dictation = ReturnType<typeof createDictation>;
