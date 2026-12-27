import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { demoFor } from '@/modules/gym/demos/demo';
import { equipmentLabel } from '@/modules/gym/exercises';
import { muscleTags, type RegionMap } from '@/modules/gym/regionMap';
import type { Exercise } from '@/modules/gym/types';
import { Chevron } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const THUMB = 56;

type Props = {
  exercise: Exercise;
  regions: RegionMap | undefined;
  /** Where the row sits in its list. A FlatList cannot wrap its rows in one card, so the rows draw it. */
  position: { first: boolean; last: boolean };
  onPress: () => void;
};

export function ExerciseRow({ exercise, regions, position, onPress }: Props) {
  const styles = useStyles();
  const demo = demoFor(exercise.slug);
  // The equipment stands in until the muscles are known.
  const detail = muscleTags(regions, exercise.id).slice(0, 2).join(', ') || equipmentLabel(exercise.equipment);

  return (
    <View style={[styles.card, position.first && styles.first, position.last && styles.last]}>
      {position.first ? null : <View style={styles.separator} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${exercise.name}, ${detail}`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.thumb}>
          {demo ? (
            <Image
              source={demo.start}
              recyclingKey={exercise.id}
              accessible={false}
              contentFit="contain"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            // Capped, because the frame does not grow with the text size.
            <Text variant="caption" maxFontSizeMultiplier={1.2} style={styles.noDemo}>
              No demo
            </Text>
          )}
        </View>
        <View style={styles.titles}>
          <Text testID="exercise-name" variant="headline">
            {exercise.name}
          </Text>
          <Text variant="footnote" tone="muted">
            {detail}
          </Text>
        </View>
        <Chevron />
      </Pressable>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  card: { backgroundColor: colors.card, overflow: 'hidden' },
  first: { borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg },
  last: { borderBottomLeftRadius: theme.radius.lg, borderBottomRightRadius: theme.radius.lg },
  // Starts where the text starts, as in iOS lists with pictures.
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: theme.spacing.sm + THUMB + 12,
    backgroundColor: colors.separator,
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: theme.spacing.sm,
    paddingRight: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: theme.radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.demoBackground,
  },
  noDemo: { color: colors.demoText, textAlign: 'center' },
  titles: { flex: 1 },
  pressed: { backgroundColor: colors.fill },
}));
