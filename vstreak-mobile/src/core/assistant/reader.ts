// What is being read aloud, without React.
import type { Speaker } from '@/core/assistant/speaker';

export function createReader(speaker: Speaker) {
  const listeners = new Set<() => void>();
  let waiting = 0;
  /** Changes when stopped, so that what ends late is not counted. */
  let turn = 0;

  const set = (next: number) => {
    waiting = next;
    listeners.forEach((listener) => listener());
  };

  return {
    /** Whether something is being read. */
    getState: () => waiting > 0,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    say: (text: string): void => {
      const mine = turn;
      set(waiting + 1);
      speaker.speak(text, () => {
        if (mine === turn) set(waiting - 1);
      });
    },
    stop: (): void => {
      if (waiting === 0) return;
      turn++;
      speaker.stop();
      set(0);
    },
  };
}
