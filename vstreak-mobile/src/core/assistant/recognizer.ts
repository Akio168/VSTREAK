// The only file that loads the package. It must not be loaded where its native part is missing, as in Expo Go.
import { requireOptionalNativeModule } from 'expo';
import type { Permission } from '@/core/usePermission';

export type RecognizerHandlers = {
  start: () => void;
  result: (transcript: string, isFinal: boolean) => void;
  error: (code: string) => void;
  end: () => void;
};

export type Recognizer = {
  /** False where the phone has no speech service. */
  available: () => boolean;
  permission: () => Promise<Permission>;
  /** Shows the phone's question, if it still may. */
  ask: () => Promise<Permission>;
  start: (lang: string) => void;
  /** Ends the recording, and the phone still sends what it heard. */
  stop: () => void;
  /** Ends the recording and drops what it heard. */
  abort: () => void;
  /** Returns what stops listening. */
  listen: (handlers: RecognizerHandlers) => () => void;
};

const permissionOf = ({ granted, canAskAgain }: { granted: boolean; canAskAgain: boolean }): Permission =>
  granted ? 'granted' : canAskAgain ? 'askable' : 'denied';

function load(): Recognizer | null {
  if (requireOptionalNativeModule('ExpoSpeechRecognition') === null) return null;
  const native = () =>
    (require('expo-speech-recognition') as typeof import('expo-speech-recognition')).ExpoSpeechRecognitionModule;
  return {
    available: () => native().isRecognitionAvailable(),
    permission: () => native().getPermissionsAsync().then(permissionOf),
    ask: () => native().requestPermissionsAsync().then(permissionOf),
    // Not continuous: it ends by itself after a pause, on every Android version.
    start: (lang) => native().start({ lang, interimResults: true, continuous: false }),
    stop: () => native().stop(),
    abort: () => native().abort(),
    listen: (handlers) => {
      const module = native();
      const subscriptions = [
        module.addListener('start', () => handlers.start()),
        module.addListener('result', (e) => handlers.result(e.results[0]?.transcript ?? '', e.isFinal)),
        module.addListener('error', (e) => handlers.error(e.error)),
        module.addListener('end', () => handlers.end()),
      ];
      return () => subscriptions.forEach((subscription) => subscription.remove());
    },
  };
}

/** The phone's speech to text. Null where the app has no native part for it, and then there is no mic. */
export const recognizer = load();
