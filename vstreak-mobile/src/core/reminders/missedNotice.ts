import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'missedNotice';
const listeners = new Set<() => void>();
let current: boolean | undefined;

function apply(on: boolean): void {
  current = on;
  listeners.forEach((listener) => listener());
}

async function load(): Promise<void> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  // A choice made meanwhile stays.
  if (current === undefined) apply(saved !== 'off');
}

/** Whether to give notice of missed tasks. It belongs to the phone, so signing out keeps it. */
export function setMissedNotice(on: boolean): void {
  apply(on);
  void AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (current === undefined) void load();
  return () => listeners.delete(listener);
}

/** On unless it was switched off. Undefined until the saved choice has been read. */
export function useMissedNotice(): boolean | undefined {
  return useSyncExternalStore(subscribe, () => current);
}
