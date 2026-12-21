import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useProfile } from '@/core/profile/profile';
import { groupHistory } from '@/modules/gym/history';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useSetActions } from '@/modules/gym/hooks/useSetActions';
import { href } from '@/modules/gym/href';
import { formatWeight } from '@/modules/gym/units';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

export function History() {
  const router = useRouter();
  const { data: sets } = useGymHistory();
  const { data: sessions } = useGymSessions();
  const { data: exercises } = useExercises();
  const { data: profile } = useProfile();
  const { deleteSet } = useSetActions();
  const unit = profile?.weight_unit ?? 'kg';
  const entries = useMemo(() => groupHistory(sessions ?? [], sets ?? [], exercises ?? []), [sessions, sets, exercises]);

  return (
    <Screen>
      <Text variant="title">History</Text>
      {entries.length === 0 ? (
        <Text tone="muted">No workouts yet. Log your first set.</Text>
      ) : (
        entries.map(({ session, groups }) => (
          <Card key={session.id}>
            <Text variant="label">{session.localDate}</Text>
            {groups.map((group) => (
              <View key={group.exerciseId} style={styles.group}>
                <Text>{group.exercise?.name ?? 'Exercise'}</Text>
                {group.sets.map((s) => (
                  <View key={s.id} style={styles.setRow}>
                    <View style={styles.setText}>
                      <Text tone="muted">{`${s.weightKg === null || s.weightKg === 0 ? 'Bodyweight' : formatWeight(s.weightKg, unit)} × ${s.reps}`}</Text>
                      {s.isWarmup ? (
                        <Text variant="caption" tone="accent">
                          Warm-up
                        </Text>
                      ) : null}
                    </View>
                    <Button title="Edit" variant="ghost" onPress={() => router.push(href(`/gym/log?setId=${s.id}`))} />
                    <Button title="Delete" variant="danger" onPress={() => deleteSet(s)} />
                  </View>
                ))}
              </View>
            ))}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.spacing.xs },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  setText: { flex: 1 },
});
