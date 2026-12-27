import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { describePr } from '@/modules/gym/describe';
import { recentExerciseIds } from '@/modules/gym/exercises';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import { useWorkoutControls } from '@/modules/gym/hooks/useWorkoutControls';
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

  const { active, start, logSet, finish } = useWorkoutControls();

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
        <ActiveWorkoutCard session={active} onLogSet={logSet} onFinish={finish} />
      ) : (
        <>
          <Button title="Log a set" onPress={logSet} />
          {active === null ? <Button title="Start workout" variant="ghost" onPress={start} /> : null}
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
