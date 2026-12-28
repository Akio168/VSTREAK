import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { cycleRegionLevel, regionLabel, selectionFromRegions, type RegionLevel, type RegionSelection } from '@/modules/gym/customExercise';
import { useCustomExercise } from '@/modules/gym/hooks/useCustomExercise';
import { useExerciseRegions } from '@/modules/gym/hooks/useExerciseRegions';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { href } from '@/modules/gym/href';
import { REGIONS } from '@/modules/gym/regions';
import type { Equipment, ExerciseKind } from '@/modules/gym/types';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';

const EQUIPMENT_CHOICES: [Equipment, string][] = [
  ['free_weight', 'Free weight'],
  ['machine', 'Machine'],
  ['cable', 'Cable'],
  ['bodyweight', 'Bodyweight'],
  ['other', 'Other'],
];
const KIND_CHOICES: [ExerciseKind, string][] = [
  ['weighted', 'Weighted'],
  ['bodyweight', 'Bodyweight (reps)'],
];
const LEVEL_LABEL: Record<RegionLevel, string> = { main: 'Main', light: 'Light', medium: 'Medium', strong: 'Strong' };

function Chip({ label, selected, disabled, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled]}
    >
      <Text variant="label" tone={selected ? 'onTint' : 'default'}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ExerciseForm() {
  const styles = useStyles();
  const { exerciseId } = useLocalSearchParams<{ exerciseId?: string }>();
  const router = useRouter();
  const { data: exercises } = useExercises();
  const { data: regions, isError: regionsFailed } = useExerciseRegions(exerciseId);
  const { create, update } = useCustomExercise();

  const [name, setName] = useState('');
  const [equipment, setEquipment] = useState<Equipment>('free_weight');
  const [kind, setKind] = useState<ExerciseKind>('weighted');
  const [selection, setSelection] = useState<RegionSelection>({});
  const [message, setMessage] = useState<string | null>(null);
  const touched = useRef({ name: false, equipment: false, selection: false });
  const initialised = useRef(false);

  const editMode = !!exerciseId;
  const editing = exerciseId ? exercises?.find((e) => e.id === exerciseId) : undefined;
  const editable = editing !== undefined && editing.userId !== null && !editing.archived;

  useEffect(() => {
    if (initialised.current || !editing || !editable || regions === undefined) return;
    initialised.current = true;
    if (!touched.current.name) setName(editing.name);
    if (!touched.current.equipment) setEquipment(editing.equipment);
    setKind(editing.kind);
    if (!touched.current.selection) setSelection(selectionFromRegions(regions));
  }, [editing, editable, regions]);

  if (editMode && (!editable || regions === undefined)) {
    return (
      <Screen>
        {editable && regionsFailed ? (
          <Text tone="danger">Could not load muscle regions. Go back and try again.</Text>
        ) : (
          <Text tone="muted">{exercises === undefined || editable ? 'Loading…' : 'Exercise not found.'}</Text>
        )}
      </Screen>
    );
  }

  const save = () => {
    if (exerciseId) {
      const result = update(exerciseId, { name, equipment, selection });
      if (result.ok) router.back();
      else setMessage(result.message);
      return;
    }
    const result = create({ name, equipment, kind, selection });
    if (result.ok) router.replace(href('/gym/exercise/' + result.id));
    else setMessage(result.message);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editMode ? 'Edit exercise' : 'New exercise' }} />
      <Text variant="title">{editMode ? 'Edit exercise' : 'New exercise'}</Text>
      <TextField
        label="Name"
        value={name}
        onChangeText={(t) => {
          touched.current.name = true;
          setName(t);
        }}
      />

      <Text variant="label" tone="muted">Equipment</Text>
      <View style={styles.row}>
        {EQUIPMENT_CHOICES.map(([value, label]) => (
          <Chip
            key={value}
            label={label}
            selected={equipment === value}
            onPress={() => {
              touched.current.equipment = true;
              setEquipment(value);
            }}
          />
        ))}
      </View>

      <Text variant="label" tone="muted">Type</Text>
      <View style={styles.row}>
        {KIND_CHOICES.map(([value, label]) => (
          <Chip key={value} label={label} selected={kind === value} disabled={editMode} onPress={() => setKind(value)} />
        ))}
      </View>
      {editMode ? (
        <Text variant="caption" tone="muted">The type cannot be changed after creation.</Text>
      ) : null}

      <Text variant="label" tone="muted">Muscles (tap to cycle)</Text>
      {REGIONS.map((region) => {
        const level = selection[region];
        return (
          <Pressable
            key={region}
            accessibilityRole="button"
            style={styles.regionRow}
            onPress={() => {
              touched.current.selection = true;
              setSelection((s) => cycleRegionLevel(s, region));
            }}
          >
            <Text>{regionLabel(region)}</Text>
            <Text testID={`level-${region}`} tone="muted">
              {level ? LEVEL_LABEL[level] : ''}
            </Text>
          </Pressable>
        );
      })}

      {message ? <Text tone="danger">{message}</Text> : null}
      <Button title={editMode ? 'Save changes' : 'Create exercise'} onPress={save} />
    </Screen>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: colors.fill,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.tintFill },
  chipDisabled: { opacity: 0.6 },
  regionRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: colors.card,
  },
}));
