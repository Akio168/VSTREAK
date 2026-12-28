import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** The current time, refreshed every `intervalMs` while the screen is focused. */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      const id = setInterval(() => setNow(new Date()), intervalMs);
      return () => clearInterval(id);
    }, [intervalMs]),
  );
  return now;
}
