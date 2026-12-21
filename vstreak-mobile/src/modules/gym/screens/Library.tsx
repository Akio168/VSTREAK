import { useMemo, useState } from 'react';
import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { equipmentLabel, filterExercises } from '@/modules/gym/exercises';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { href } from '@/modules/gym/href';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

export function Library() {
  const router = useRouter();
  const { data: exercises } = useExercises();
  const [query, setQuery] = useState('');
  const visible = useMemo(() => filterExercises((exercises ?? []).filter((e) => !e.archived), query), [exercises, query]);

  return (
    <Screen>
      <Button title="Add custom exercise" variant="ghost" onPress={() => router.push(href('/gym/exercise/new'))} />
      <TextField value={query} onChangeText={setQuery} placeholder="Search exercises" accessibilityLabel="Search exercises" />
      {exercises === undefined ? (
        <Text tone="muted">Loading exercises…</Text>
      ) : visible.length === 0 ? (
        <Text tone="muted">No exercises match your search.</Text>
      ) : (
        visible.map((e) => (
          <Pressable key={e.id} accessibilityRole="button" onPress={() => router.replace(href(`/gym/log?exerciseId=${e.id}`))}>
            <Card>
              <Text testID="exercise-name" variant="label">
                {e.name}
              </Text>
              <Text variant="caption" tone="muted">
                {equipmentLabel(e.equipment)}
              </Text>
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
