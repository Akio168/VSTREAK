// The only file that loads the package. It must not be loaded where its native part is missing.
import { requireOptionalNativeModule } from 'expo';

export type Speaker = {
  /** Queued after what is being spoken. `done` is called once, however it ends. */
  speak: (text: string, done: () => void) => void;
  stop: () => void;
};

const LANGUAGE = 'en-SG';

/** The text in parts the phone takes, cut between words where it can be. */
function parts(text: string, max: number): string[] {
  const found: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const space = rest.lastIndexOf(' ', max);
    const end = space > 0 ? space : max;
    found.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  return [...found, rest];
}

function load(): Speaker | null {
  if (requireOptionalNativeModule('ExpoSpeech') === null) return null;
  const speech = () => require('expo-speech') as typeof import('expo-speech');
  return {
    speak: (text, done) => {
      const { speak, maxSpeechInputLength } = speech();
      const all = parts(text, maxSpeechInputLength);
      all.forEach((part, i) => {
        const last = i === all.length - 1 ? done : undefined;
        speak(part, { language: LANGUAGE, onDone: last, onStopped: last, onError: last });
      });
    },
    stop: () => void speech().stop().catch(() => undefined),
  };
}

/** The phone's voice. Null where the app has no native part for it. */
export const speaker = load();
