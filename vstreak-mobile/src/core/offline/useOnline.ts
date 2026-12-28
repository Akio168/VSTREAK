import { useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';

const subscribe = (changed: () => void) => onlineManager.subscribe(changed);
const isOnlineNow = () => onlineManager.isOnline();

/** Whether there is a connection, as the write queue sees it. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnlineNow);
}
