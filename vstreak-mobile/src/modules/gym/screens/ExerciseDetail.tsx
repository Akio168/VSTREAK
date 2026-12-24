import { useMemo } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useProfile } from '@/core/profile/profile';
import { exerciseSeries } from '@/modules/gym/charts';
import { equipmentLabel } from '@/modules/gym/exercises';
import { useCustomExercise } from '@/modules/gym/hooks/useCustomExercise';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { href } from '@/modules/gym/href';
import { exerciseSummary } from '@/modules/gym/pr';
import { formatWeight } from '@/modules/gym/units';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { describeTrend } from '@/ui/charts/describe';
import { LineChart } from '@/ui/charts/LineChart';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { data: exercises } = useExercises();
  const { data: history } = useGymHistory();
  const { data: profile } = useProfile();
  const { archive } = useCustomExercise();
  const unit = profile?.weight_unit ?? 'kg';
  const exercise = exercises?.find((e) => e.id === id);

  const sets = useMemo(
    () => (history ?? []).filter((s) => s.exerciseId === id).sort((a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt)),
    [history, id],
  );
  const summary = useMemo(() => (exercise ? exerciseSummary(exercise.kind, sets) : null), [exercise, sets]);
  const series = useMemo(() => (exercise ? exerciseSeries(exercise.kind, sets) : []), [exercise, sets]);

  if (!exercise || !summary) {
    return (
      <Screen>
        <Text tone="muted">{exercises === undefined ? 'Loading…' : 'Exercise not found.'}</Text>
      </Screen>
    );
  }

  const chartName = exercise.kind === 'weighted' ? 'Estimated 1RM' : 'Best reps per day';
  const chartValue = (v: number) => (exercise.kind === 'weighted' ? formatWeight(v, unit) : `${v} reps`);

  return (
    <Screen>
      <Text variant="title">{exercise.name}</Text>
      <Text variant="caption" tone="muted">
        {equipmentLabel(exercise.equipment)}
      </Text>
      {exercise.archived ? (
        <Text variant="caption" tone="muted">
          Archived
        </Text>
      ) : null}

      {history === undefined ? (
        <Text tone="muted">Loading…</Text>
      ) : sets.length === 0 ? (
        <Text tone="muted">No sets logged for this exercise yet.</Text>
      ) : (
        <>
          <Card>
            {summary.bestE1rm !== null ? <Text>{`Best estimated 1RM: ${formatWeight(summary.bestE1rm, unit)}`}</Text> : null}
            {summary.bestReps !== null ? <Text>{`Best reps: ${summary.bestReps}`}</Text> : null}
            {summary.repMaxes.map((r) => (
              <Text key={r.reps} tone="muted">{`${r.reps} reps: ${formatWeight(r.weightKg, unit)}`}</Text>
            ))}
          </Card>
          <Card>
            <Text variant="label">{chartName}</Text>
            <LineChart
              points={series}
              format={chartValue}
              summary={describeTrend(chartName, series, chartValue)}
              emptyText="Log a few more sets to see a trend"
            />
          </Card>
          <Card>
            <Text variant="label">Recent sets</Text>
            {sets.slice(0, 10).map((s) => (
              <Text key={s.id} tone="muted">
                {s.weightKg === null || s.weightKg === 0 ? `${s.reps} reps` : `${formatWeight(s.weightKg, unit)} × ${s.reps}`}
              </Text>
            ))}
          </Card>
        </>
      )}

      {exercise.archived ? null : (
        <Button title="Log a set" onPress={() => router.push(href(`/gym/log?exerciseId=${exercise.id}`))} />
      )}
      {exercise.userId !== null && !exercise.archived ? (
        <>
          <Button title="Edit exercise" variant="ghost" onPress={() => router.push(href(`/gym/exercise/new?exerciseId=${exercise.id}`))} />
          <Button
            title="Archive exercise"
            variant="danger"
            onPress={() =>
              Alert.alert('Archive exercise?', 'It will disappear from the exercise list. Your history keeps it.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Archive',
                  style: 'destructive',
                  onPress: () => {
                    archive(exercise.id);
                    router.replace(href('/gym/library'));
                  },
                },
              ])
            }
          />
        </>
      ) : null}
    </Screen>
  );
}
