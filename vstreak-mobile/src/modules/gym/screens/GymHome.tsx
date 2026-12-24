import { useCallback, useEffect, useMemo } from 'react';
import { Alert, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { describePr } from '@/modules/gym/describe';
import { recentExerciseIds } from '@/modules/gym/exercises';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useWorkout } from '@/modules/gym/hooks/useWorkout';
import { activeWorkout } from '@/modules/gym/workout';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import { href } from '@/modules/gym/href';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

export function GymHome() {
  const router = useRouter();
  const { data: history } = useGymHistory();
  const { data: exercises } = useExercises();
  const { data: profile } = useProfile();
  const { prs, ready } = useWeeklyPrs();
  const unit = profile?.weight_unit ?? 'kg';
  const timeZone = resolveTimeZone(profile?.timezone);

  const today = localDateString(new Date(), timeZone);
  const todaySets = useMemo(() => (history ?? []).filter((s) => s.localDate === today), [history, today]);
  const todayExercises = new Set(todaySets.map((s) => s.exerciseId)).size;
  const nameOf = (id: string) => exercises?.find((e) => e.id === id)?.name ?? 'Exercise';
  const recent = useMemo(() => {
    const archivedIds = new Set((exercises ?? []).filter((e) => e.archived).map((e) => e.id));
    return recentExerciseIds(history ?? [], 5, archivedIds);
  }, [history, exercises]);

  const { data: sessions } = useGymSessions();
  const { start, finish, closeStale } = useWorkout();
  const active = useMemo(() => activeWorkout(sessions ?? []), [sessions]);

  // Forgotten workouts are closed or discarded whenever this screen gains focus (and once the data first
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

  function onFinish() {
    if (!active) return;
    const hasSets = (history ?? []).some((s) => s.sessionId === active.id);
    if (history !== undefined && !hasSets) {
      Alert.alert('Discard workout?', 'This workout has no sets.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => finish(active.id) },
      ]);
      return;
    }
    const result = finish(active.id);
    if (result.ok && result.outcome === 'finished') router.push(href(`/gym/workout/${active.id}`));
  }

  return (
    <Screen>
      <Text variant="title">Gym</Text>

      <Card>
        <Text variant="label">Today</Text>
        {todaySets.length === 0 ? (
          <Text tone="muted">No sets logged today.</Text>
        ) : (
          <Text>{`${todaySets.length} ${todaySets.length === 1 ? 'set' : 'sets'} across ${todayExercises} ${todayExercises === 1 ? 'exercise' : 'exercises'}`}</Text>
        )}
      </Card>

      {active ? (
        <ActiveWorkoutCard session={active} onLogSet={() => router.push(href('/gym/log'))} onFinish={onFinish} />
      ) : (
        <>
          <Button title="Log a set" onPress={() => router.push(href('/gym/log'))} />
          {sessions !== undefined ? <Button title="Start workout" variant="ghost" onPress={() => void start()} /> : null}
        </>
      )}
      <Button title="Browse exercises" variant="ghost" onPress={() => router.push(href('/gym/library'))} />
      <Button title="History" variant="ghost" onPress={() => router.push(href('/gym/history'))} />
      <Button title="Progress" variant="ghost" onPress={() => router.push(href('/gym/progress'))} />
      <Button title="Body stats" variant="ghost" onPress={() => router.push(href('/body-stats'))} />

      {recent.length > 0 ? (
        <Card>
          <Text variant="label">Recent</Text>
          {recent.map((id) => (
            <View key={id} style={styles.recentRow}>
              <Pressable accessibilityRole="button" onPress={() => router.push(href(`/gym/log?exerciseId=${id}`))}>
                <Text>{nameOf(id)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push(href(`/gym/exercise/${id}`))}>
                <Text tone="accent">Details</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <Text variant="label">PRs this week</Text>
        {!ready ? (
          <Text tone="muted">Loading…</Text>
        ) : prs.length === 0 ? (
          <Text tone="muted">No PRs yet this week.</Text>
        ) : (
          prs.map((pr, i) => (
            <Text key={`${pr.setId}-${pr.kind}-${i}`} tone="accent">{`${nameOf(pr.exerciseId)}: ${describePr(pr, unit)}`}</Text>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  recentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm },
});
