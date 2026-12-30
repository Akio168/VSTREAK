import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** `askable`: not allowed, but the phone may still show its question. */
export type Permission = 'granted' | 'askable' | 'denied';

type Source = { permission: () => Promise<Permission>; ask: () => Promise<boolean> };
export type PermissionState = { permission: Permission | undefined; ask: () => Promise<void> };

/**
 * Whether the phone allows something, checked again when the app comes back from the phone's settings. Undefined while it
 * is not known, also while the phone's question is open. `ask` asks once: a refusal counts as `denied` from then on,
 * even where the phone would ask again.
 */
export function usePermission(source: Source): PermissionState {
  const [permission, setPermission] = useState<Permission>();
  const answer = useRef<'open' | 'refused'>(undefined);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const found = await source.permission();
      if (!active || answer.current === 'open') return;
      setPermission(found === 'askable' && answer.current === 'refused' ? 'denied' : found);
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [source]);

  const ask = async () => {
    if (answer.current || permission === 'granted') return;
    answer.current = 'open';
    setPermission(undefined);
    const allowed = await source.ask();
    answer.current = allowed ? undefined : 'refused';
    setPermission(allowed ? 'granted' : 'denied');
  };

  return { permission, ask };
}
