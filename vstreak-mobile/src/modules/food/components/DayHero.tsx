import { View } from 'react-native';
import { progressOf, totalsOf, type Nutrient } from '@/modules/food/totals';
import type { FoodSettings, Meal } from '@/modules/food/types';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { LinkButton } from '@/ui/LinkButton';
import { Meter } from '@/ui/Meter';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// Already large, so it stops growing before the rest of the text does.
const HERO_GROWTH = 1.9;

type Props = {
  meals: readonly Meal[];
  /** Undefined while the targets are loading. */
  settings: FoodSettings | undefined;
  onSetTarget: () => void;
};

/** What is left today, over a bar of what was eaten, then protein, carbs and fat. */
export function DayHero({ meals, settings, onSetTarget }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const kcalTarget = settings?.kcalTarget ?? null;
  const proteinTarget = settings?.proteinTargetG ?? null;
  const items = meals.flatMap((meal) => meal.items);
  const totals = totalsOf(items);
  const count = `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}`;
  const calories = kcalTarget === null ? null : progressOf(totals.kcal, kcalTarget);

  const [figure, unit] = !calories
    ? [totals.kcal, 'kcal eaten']
    : calories.over > 0
      ? [calories.over, `kcal over ${grouped(kcalTarget!)}`]
      : [calories.left, `kcal left of ${grouped(kcalTarget!)}`];

  const setTarget =
    kcalTarget === null && settings ? <LinkButton centered title="Set a daily target" onPress={onSetTarget} /> : null;
  // With nothing eaten there are only zeros to show, and the screen says so in words.
  const empty = meals.length === 0;
  if (empty && !calories) return setTarget && <Card>{setTarget}</Card>;

  const macro = (label: string, key: Nutrient, target: number | null) => {
    // With no value at all there is no sum, and a zero would claim there is one.
    const unknown = items.length > 0 && items.every((item) => item[key] === null);
    const value = unknown ? '–' : `${grouped(totals[key])} g`;
    const spoken = unknown ? 'not known' : `${grouped(totals[key])} grams`;
    return (
      <View
        accessible
        accessibilityLabel={`${label} ${spoken}${target === null ? '' : ` of ${grouped(target)}`}`}
        style={[styles.macro, !large && styles.cell]}
      >
        <Text variant="footnote" tone="muted">
          {label}
        </Text>
        <Text variant="heading" style={styles.numeric}>
          {value}
        </Text>
        {target === null ? null : <Meter fraction={totals[key] / target} color={colors.protein} />}
      </View>
    );
  };

  return (
    <Card style={styles.card}>
      <View accessible style={styles.centre}>
        <Text variant="display" style={styles.numeric} maxFontSizeMultiplier={HERO_GROWTH}>
          {grouped(figure)}
        </Text>
        <Text variant="footnote" tone="muted" style={styles.text}>
          {`${unit}${totals.isEstimate ? ' · estimated' : ''}`}
        </Text>
      </View>
      {calories ? (
        <View
          testID="day-meter"
          accessible
          accessibilityRole="image"
          accessibilityLabel={`${grouped(totals.kcal)} of ${grouped(kcalTarget!)} kilocalories, in ${count}`}
        >
          <Meter fraction={calories.fraction} color={colors.calories} height={10} />
        </View>
      ) : (
        setTarget
      )}
      {empty ? null : (
        <View style={[styles.macros, large && styles.stacked]}>
          {macro('Protein', 'proteinG', proteinTarget)}
          {macro('Carbs', 'carbsG', null)}
          {macro('Fat', 'fatG', null)}
        </View>
      )}
      {totals.incomplete.length > 0 ? (
        <Text variant="footnote" tone="muted">
          Some foods have no protein, carbs or fat value.
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = createStyles(({ colors }) => ({
  card: { padding: theme.spacing.lg - theme.spacing.xs },
  centre: { alignItems: 'center' },
  text: { textAlign: 'center' },
  numeric: { fontVariant: ['tabular-nums'] },
  macros: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.md,
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
  },
  stacked: { flexDirection: 'column' },
  cell: { flex: 1 },
  macro: { gap: theme.spacing.xs },
}));
