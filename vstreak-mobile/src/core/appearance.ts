import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type AppearanceChoice = 'system' | 'light' | 'dark';

const KEY = 'appearance';
const listeners = new Set<() => void>();
let current: AppearanceChoice = 'system';
let chosen = false;

function apply(choice: AppearanceChoice): void {
  current = choice;
  // Overrides the appearance for the whole app, so `useTheme` and native controls follow.
  Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
  listeners.forEach((listener) => listener());
}

/** Restores the saved choice. It belongs to the device, so signing out keeps it. */
export async function loadAppearance(): Promise<void> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!chosen && (saved === 'light' || saved === 'dark')) apply(saved);
}

export function setAppearance(choice: AppearanceChoice): void {
  chosen = true;
  apply(choice);
  void AsyncStorage.setItem(KEY, choice).catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppearance(): AppearanceChoice {
  return useSyncExternalStore(subscribe, () => current);
}
