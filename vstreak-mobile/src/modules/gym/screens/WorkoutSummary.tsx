import { useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { bodyweightOn } from '@/core/body/bodyweight';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { useProfile } from '@/core/profile/profile';
import { formatWeight } from '@/modules/gym/units';
import { sessionCalories } from '@/modules/gym/calories';
import { describePr } from '@/modules/gym/describe';
import { formatDuration } from '@/modules/gym/format';
import { groupHistory } from '@/modules/gym/history';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useNow } from '@/modules/gym/hooks/useNow';
import { useWorkout } from '@/modules/gym/hooks/useWorkout';
import { href } from '@/modules/gym/href';
import { analyzeAll } from '@/modules/gym/pr';
import { workoutStats } from '@/modules/gym/workout';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export function WorkoutSummary() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { data: sessions } = useGymSessions();
  const { data: history } = useGymHistory();
  const { data: exercises } = useExercises();
  const { data: measurements } = useBodyMeasurements();
  const { data: profile } = useProfile();
  const { setCalories } = useWorkout();
  const now = useNow(1000);
  const unit = profile?.weight_unit ?? 'kg';
  const [kcalText, setKcalText] = useState('');
  const [kcalError, setKcalError] = useState<string | null>(null);

  const session = sessions?.find((s) => s.id === id);
  const analyses = useMemo(() => analyzeAll(exercises ?? [], history ?? []), [exercises, history]);

  if (sessions === undefined) {
    return (
      <Screen>
        <Text tone="muted">Loading…</Text>
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <Text tone="muted">Workout not found.</Text>
      </Screen>
    );
  }

  const sets = history ?? [];
  const stats = workoutStats(session, sets, analyses, now);
  const calories = sessionCalories(session, sets, bodyweightOn(measurements ?? [], session.localDate), now);
  const nameOf = (exerciseId: string) => exercises?.find((e) => e.id === exerciseId)?.name ?? 'Exercise';
  const groups = groupHistory([session], sets, exercises ?? [])[0]?.groups ?? [];

  function saveCalories() {
    const trimmed = kcalText.trim();
    const value = /^\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : Number.NaN;
    const message = setCalories(session!.id, value);
    setKcalError(message);
    if (!message) setKcalText('');
  }

  return (
    <Screen>
      <Card>
        <Text variant="label">{session.localDate}</Text>
        {session.endedAt === null ? <Text tone="accent">In progress</Text> : null}
        <Text variant="title">{formatDuration(stats.durationMs)}</Text>
        <Text>{formatWeight(stats.volumeKg, unit)}</Text>
        <Text tone="muted">{`Working sets: ${stats.workingSets}`}</Text>
        <Text tone="muted">{`Warm-up sets: ${stats.warmupSets}`}</Text>
        <Text tone="muted">{`Exercises: ${stats.exerciseCount}`}</Text>
      </Card>

      <Card>
        <Text variant="label">PRs</Text>
        {stats.prs.length === 0 ? (
          <Text tone="muted">No PRs in this workout.</Text>
        ) : (
          stats.prs.map((pr, i) => (
            <Text key={`${pr.setId}-${pr.kind}-${i}`} tone="accent">{`${nameOf(pr.exerciseId)}: ${describePr(pr, unit)}`}</Text>
          ))
        )}
      </Card>

      <Card>
        <Text variant="label">Calories</Text>
        {calories.needsBodyweight ? (
          <>
            <Text tone="muted">Add your bodyweight to see calories.</Text>
            <Button title="Body stats" variant="ghost" onPress={() => router.push(href('/body-stats'))} />
          </>
        ) : (
          <Text>{`${grouped(Math.round(calories.kcal ?? 0))} kcal${calories.source === 'estimate' ? ' (approximate)' : ''}`}</Text>
        )}
        <TextField label="Calories (kcal)" value={kcalText} onChangeText={setKcalText} keyboardType="decimal-pad" error={kcalError} />
        <Button title="Save calories" onPress={saveCalories} />
        {session.caloriesSource === 'manual' ? (
          <Button title="Use estimate" variant="ghost" onPress={() => setCalories(session.id, null)} />
        ) : null}
      </Card>

      {groups.map((group) => (
        <Card key={group.exerciseId}>
          <Text variant="label">{group.exercise?.name ?? nameOf(group.exerciseId)}</Text>
          {group.sets.map((s) => (
            <Text key={s.id} tone="muted">
              {`${s.weightKg === null || s.weightKg === 0 ? 'Bodyweight' : formatWeight(s.weightKg, unit)} × ${s.reps}${s.isWarmup ? ' (warm-up)' : ''}`}
            </Text>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
