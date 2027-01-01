// What a person has chosen about the assistant, kept on this phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

const NOTICE = 'assistantNotice';
const offKey = (userId: string) => `assistantOff:${userId}`;
const readKey = (userId: string) => `assistantReadAloud:${userId}`;

/** What has been read or written so far; null is nothing saved. */
const values = new Map<string, string | null>();
const listeners = new Set<() => void>();

function apply(key: string, value: string | null): void {
  values.set(key, value);
  listeners.forEach((listener) => listener());
}

function save(key: string, value: string | null): void {
  apply(key, value);
  const saved = value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, value);
  void saved.catch(() => undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Undefined until it has been read. When reading fails it is `unreadable`, and where that is undefined too, it is read
 * again by the next screen that asks.
 */
function useSaved(key: string | null, unreadable?: null): string | null | undefined {
  const value = useSyncExternalStore(
    subscribe,
    useCallback(() => (key === null ? undefined : values.get(key)), [key]),
  );
  useEffect(() => {
    if (key === null || values.has(key)) return;
    void AsyncStorage.getItem(key).then(
      // A choice made meanwhile stays.
      (saved) => (values.has(key) ? undefined : apply(key, saved)),
      () => (values.has(key) || unreadable === undefined ? undefined : apply(key, unreadable)),
    );
  }, [key, unreadable]);
  return value;
}

/** Whether this person has accepted what the notice says. Undefined until known. */
export function useNoticeAccepted(userId: string | undefined): boolean | undefined {
  // Unreadable counts as not accepted, which shows the notice.
  const value = useSaved(userId ? NOTICE : null, null);
  return value === undefined ? undefined : value === userId;
}

export const acceptNotice = (userId: string) => save(NOTICE, userId);
export const forgetNotice = () => save(NOTICE, null);

const ids = (saved: string | null): string[] => (saved ? saved.split(',') : []);

/** The modules this person has switched off. Undefined until known. */
export function useOffModules(userId: string | undefined): string[] | undefined {
  const value = useSaved(userId ? offKey(userId) : null);
  return value === undefined ? undefined : ids(value);
}

/** Only after `useOffModules` has read the choices. */
export function setModuleOn(userId: string, id: string, on: boolean): void {
  const others = ids(values.get(offKey(userId)) ?? null).filter((other) => other !== id);
  save(offKey(userId), (on ? others : [...others, id]).join(',') || null);
}

/** Whether answers are spoken for this person. Off until they turn it on, undefined until known. */
export function useReadAloud(userId: string | undefined): boolean | undefined {
  const value = useSaved(userId ? readKey(userId) : null);
  return value === undefined ? undefined : value === 'on';
}

export const setReadAloud = (userId: string, on: boolean) => save(readKey(userId), on ? 'on' : null);
