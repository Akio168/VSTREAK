import { useCallback, useEffect, useMemo } from 'react';
import { Alert, AppState } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useWorkout } from '@/modules/gym/hooks/useWorkout';
import { href } from '@/modules/gym/href';
import type { GymSession } from '@/modules/gym/types';
import { activeWorkout } from '@/modules/gym/workout';

export type WorkoutControls = {
  /** Undefined while the sessions load. */
  active: GymSession | null | undefined;
  start: () => void;
  logSet: () => void;
  /** Asks before discarding an empty workout; otherwise finishes and opens the summary. */
  finish: () => void;
};

/** Pass `fromOtherTab` when the caller is not inside the gym stack, such as a dashboard widget. */
export function useWorkoutControls(options?: { fromOtherTab?: boolean }): WorkoutControls {
  const router = useRouter();
  const { data: history } = useGymHistory();
  const { data: sessions } = useGymSessions();
  const { start: startWorkout, finish: finishWorkout, closeStale } = useWorkout();
  const active = useMemo(() => (sessions === undefined ? undefined : activeWorkout(sessions)), [sessions]);

  // Forgotten workouts are closed or discarded whenever the calling screen gains focus (and once the data first
  // arrives) and whenever the app returns to the foreground. closeStale is safe to call repeatedly.
  const loaded = sessions !== undefined && history !== undefined;
  useFocusEffect(
    useCallback(() => {
      if (loaded) closeStale();
    }, [loaded, closeStale]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') closeStale();
    });
    return () => subscription.remove();
  }, [closeStale]);

  // From another tab the Gym list is loaded underneath, so Back and Done lead to it.
  function open(path: string) {
    if (options?.fromOtherTab) router.push(href(path), { withAnchor: true });
    else router.push(href(path));
  }

  function finish() {
    if (!active) return;
    const hasSets = (history ?? []).some((s) => s.sessionId === active.id);
    if (history !== undefined && !hasSets) {
      Alert.alert('Discard workout?', 'This workout has no sets.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => finishWorkout(active.id) },
      ]);
      return;
    }
    const result = finishWorkout(active.id);
    if (result.ok && result.outcome === 'finished') open(`/gym/workout/${active.id}`);
  }

  return { active, start: () => void startWorkout(), logSet: () => open('/gym/log'), finish };
}
