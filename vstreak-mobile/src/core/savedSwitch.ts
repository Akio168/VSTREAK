import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** A choice between on and off that is kept on this phone. */
export function savedSwitch(key: string, initial: boolean) {
  const listeners = new Set<() => void>();
  let current: boolean | undefined;

  function apply(on: boolean): void {
    current = on;
    listeners.forEach((listener) => listener());
  }

  async function load(): Promise<void> {
    const saved = await AsyncStorage.getItem(key).catch(() => null);
    // A choice made meanwhile stays.
    if (current === undefined) apply(saved === null ? initial : saved === 'on');
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (current === undefined) void load();
    return () => listeners.delete(listener);
  }

  return {
    set(on: boolean): void {
      apply(on);
      void AsyncStorage.setItem(key, on ? 'on' : 'off').catch(() => undefined);
    },
    /** Undefined until the saved choice has been read. */
    useValue: (): boolean | undefined => useSyncExternalStore(subscribe, () => current),
  };
}
