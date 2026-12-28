import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useProfile } from '@/core/profile/profile';
import { describePr } from '@/modules/gym/describe';
import { equipmentLabel, lastSetFor } from '@/modules/gym/exercises';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { WorkoutBanner } from '@/modules/gym/components/WorkoutBanner';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useLogSet, type LogSetResult } from '@/modules/gym/hooks/useLogSet';
import { useSetActions } from '@/modules/gym/hooks/useSetActions';
import { href } from '@/modules/gym/href';
import { activeWorkout } from '@/modules/gym/workout';
import { formatInputWeight, parseWeightInput } from '@/modules/gym/units';
import { validateSetInput } from '@/modules/gym/validation';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useTheme } from '@/ui/theme';

export function QuickLog() {
  const { colors } = useTheme();
  const { exerciseId, setId } = useLocalSearchParams<{ exerciseId?: string; setId?: string }>();
  const router = useRouter();
  const { data: exercises = [] } = useExercises();
  const { data: history } = useGymHistory();
  // Also loads sessions started on other devices, for the session picker.
  const { data: sessions } = useGymSessions();
  const active = useMemo(() => activeWorkout(sessions ?? []), [sessions]);
  const { data: profile } = useProfile();
  const unit = profile?.weight_unit ?? 'kg';
  const logSet = useLogSet();
  const { editSet } = useSetActions();

  const editing = useMemo(() => (setId ? (history?.find((s) => s.id === setId) ?? null) : null), [history, setId]);
  const found = exercises.find((e) => e.id === (editing?.exerciseId ?? exerciseId));
  // An archived exercise cannot take new sets, but an existing set of it can still be edited.
  const exercise = found?.archived && !editing ? undefined : found;

  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [warmup, setWarmup] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<LogSetResult, { ok: true }> | null>(null);
  const prefilled = useRef(false);
  const touched = useRef({ weight: false, reps: false, warmup: false });
  const prefilledWeightText = useRef<string | null>(null);

  // Start from the set being edited, or the last set for this exercise, once.
  useEffect(() => {
    if (prefilled.current || !exercise) return;
    const source = editing ?? (history ? lastSetFor(history, exercise.id) : null);
    if (!source) return;
    prefilled.current = true;
    const weightText = source.weightKg === null ? '' : formatInputWeight(source.weightKg, unit);
    if (!touched.current.weight) {
      setWeight(weightText);
      if (editing) prefilledWeightText.current = weightText;
    }
    if (!touched.current.reps) setReps(String(source.reps));
    if (!touched.current.warmup) setWarmup(editing ? source.isWarmup : false);
  }, [editing, exercise, history, unit]);

  const headerTitle = setId ? 'Edit set' : 'Log a set';

  if (!exercise) {
    return (
      <Screen>
        <Stack.Screen options={{ title: headerTitle }} />
        {setId && !editing ? (
          <Text tone="muted">{history === undefined ? 'Loading…' : 'This set no longer exists.'}</Text>
        ) : (
          <Card>
            <Text variant="label">Choose an exercise</Text>
            <Button title="Browse exercises" onPress={() => router.replace(href('/gym/library'))} />
          </Card>
        )}
      </Screen>
    );
  }

  const weightLabel =
    exercise.kind === 'bodyweight' ? 'Added weight (optional)' : `Weight (${unit})`;

  function submit() {
    if (!exercise) return;
    const trimmed = weight.trim();
    const keepStored = editing !== null && prefilledWeightText.current !== null && weight === prefilledWeightText.current;
    const weightKg = keepStored ? editing.weightKg : trimmed === '' ? null : parseWeightInput(trimmed, unit);
    if (!keepStored && trimmed !== '' && weightKg === null) {
      setMessage('Enter a valid weight.');
      return;
    }
    const repsNumber = /^\d+$/.test(reps.trim()) ? Number(reps.trim()) : null;
    const problem = validateSetInput(exercise.kind, weightKg, repsNumber);
    if (problem) {
      setMessage(problem);
      return;
    }
    setMessage(null);

    if (editing) {
      editSet(editing, { weightKg, reps: repsNumber!, isWarmup: warmup });
      router.back();
      return;
    }
    const outcome = logSet({ exercise, weightKg, reps: repsNumber!, isWarmup: warmup });
    if (outcome.ok) setResult(outcome);
    else setMessage(outcome.message);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? 'Edit set' : 'Log a set' }} />
      {active && !setId ? <WorkoutBanner session={active} /> : null}
      <Card>
        <Text variant="label">{exercise.name}</Text>
        <Text variant="caption" tone="muted">
          {equipmentLabel(exercise.equipment)}
        </Text>
      </Card>

      <Card>
        <TextField label={weightLabel} value={weight} onChangeText={(v) => {
            touched.current.weight = true;
            setWeight(v);
          }} placeholder="Weight" keyboardType="decimal-pad" />
        <TextField label="Reps" value={reps} onChangeText={(v) => {
            touched.current.reps = true;
            setReps(v);
          }} placeholder="Reps" keyboardType="number-pad" />
        <View style={styles.row}>
          <Text>Warm-up set</Text>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel="Warm-up set"
            value={warmup}
            onValueChange={(v) => {
              touched.current.warmup = true;
              setWarmup(v);
            }}
            trackColor={{ true: colors.tintFill, false: colors.fill }}
            // On, the track is the accent, which the default white thumb would vanish into.
            thumbColor={warmup ? colors.onTint : undefined}
          />
        </View>
        {message ? (
          <Text variant="caption" tone="danger">
            {message}
          </Text>
        ) : null}
        <Button title={editing ? 'Save changes' : 'Save set'} onPress={submit} />
      </Card>

      {result ? (
        <Card>
          {result.analysis === null ? (
            <Text tone="muted">PR check pending until your history loads.</Text>
          ) : result.analysis.first ? (
            <Text>First log for this exercise. Your baseline is set.</Text>
          ) : result.analysis.prs.length === 0 ? (
            <Text tone="muted">Set saved.</Text>
          ) : (
            result.analysis.prs.map((pr, i) => (
              <Text key={`${pr.kind}-${i}`} tone="accent">
                {describePr(pr, unit)}
              </Text>
            ))
          )}
        </Card>
      ) : null}

      <Pressable accessibilityRole="button" onPress={() => router.back()}>
        <Text tone="muted">Done</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
