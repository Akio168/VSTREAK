import { Platform, View } from 'react-native';
import { SavedPhoto } from '@/modules/food/components/PhotoStrip';
import { dayTape } from '@/modules/food/tape';
import { totalsOf, type Nutrient } from '@/modules/food/totals';
import type { FoodSettings, Meal } from '@/modules/food/types';
import { grouped } from '@/ui/format';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { boldWeight, createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// Already large, so it stops growing before the rest of the text does.
const HERO_GROWTH = 1.9;

type Props = {
  meals: readonly Meal[];
  /** Undefined while the targets are loading. */
  settings: FoodSettings | undefined;
  onSetTarget: () => void;
};

/** What is left today, over a bar of the meals that used it. Protein, the only other target, has a bar too. */
export function DayHero({ meals, settings, onSetTarget }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const kcalTarget = settings?.kcalTarget ?? null;
  const proteinTarget = settings?.proteinTargetG ?? null;
  const tape = dayTape(meals, kcalTarget);
  const items = meals.flatMap((meal) => meal.items);
  const totals = totalsOf(items);
  const count = `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}`;

  const [figure, unit] =
    tape.left === null
      ? [tape.total, 'kcal eaten']
      : tape.left >= 0
        ? [tape.left, 'kcal left']
        : [-tape.left, 'kcal over'];
  const caption = `${kcalTarget === null ? count : `${grouped(tape.total)} eaten`}${totals.isEstimate ? ' · estimated' : ''}`;

  const macro = (label: string, key: Nutrient, target: number | null) => {
    // With no value at all there is no sum, and a zero would claim there is one.
    const unknown = items.length > 0 && items.every((item) => item[key] === null);
    const value = unknown ? '–' : `${grouped(totals[key])} g`;
    const spoken = unknown ? 'not known' : `${grouped(totals[key])} grams`;
    return (
      <View
        accessible
        accessibilityLabel={`${label} ${spoken}${target === null ? '' : ` of ${grouped(target)}`}`}
        style={!large && (target === null ? styles.cell : styles.wideCell)}
      >
        <View style={styles.name}>
          {key === 'proteinG' ? <View style={styles.dot} /> : null}
          <Text variant="footnote" tone="muted">
            {label}
          </Text>
        </View>
        <Text variant="heading">
          {value}
          {target === null ? null : (
            <Text variant="footnote" tone="muted">
              {` of ${grouped(target)}`}
            </Text>
          )}
        </Text>
        {target === null ? null : (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.min(100, (totals[key] / target) * 100)}%` }]} />
          </View>
        )}
      </View>
    );
  };

  return (
    <View>
      <View accessible style={styles.headline}>
        <Text style={styles.hero} maxFontSizeMultiplier={HERO_GROWTH}>
          {grouped(figure)}
        </Text>
        <Text variant="headline" tone="muted">
          {unit}
        </Text>
      </View>
      <View
        testID="day-tape"
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${grouped(tape.total)}${kcalTarget === null ? '' : ` of ${grouped(kcalTarget)}`} kilocalories, in ${count}`}
        style={styles.tape}
      >
        {tape.segments.map(({ meal, share }) => (
          <View key={meal.id} style={[styles.segment, { flexGrow: share }, meal.photos.length === 0 && styles.plain]}>
            {meal.photos.length > 0 ? <SavedPhoto photo={meal.photos[0]} label="Meal photo" fill /> : null}
          </View>
        ))}
        {tape.free > 0 ? (
          <View style={[styles.free, { flexGrow: tape.free }]}>
            {meals.length === 0 ? (
              <Text variant="footnote" tone="muted" maxFontSizeMultiplier={HERO_GROWTH} style={styles.center}>
                Your first meal starts here
              </Text>
            ) : null}
          </View>
        ) : null}
        {tape.mark === null ? null : <View style={[styles.mark, { left: `${tape.mark * 100}%` }]} />}
      </View>
      <View style={styles.axis}>
        <Text variant="footnote" tone="muted">
          {caption}
        </Text>
        {kcalTarget !== null ? (
          <Text variant="footnote" tone="muted">{`Target ${grouped(kcalTarget)}`}</Text>
        ) : settings ? (
          <LinkButton title="Set a daily target" onPress={onSetTarget} />
        ) : null}
      </View>
      <View style={[styles.macros, large && styles.stacked]}>
        {macro('Protein', 'proteinG', proteinTarget)}
        {macro('Carbs', 'carbsG', null)}
        {macro('Fat', 'fatG', null)}
      </View>
      {totals.incomplete.length > 0 ? (
        <Text variant="footnote" tone="muted" style={styles.missing}>
          Some foods have no protein, carbs or fat value.
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  headline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: theme.spacing.sm },
  hero: { fontSize: 64, fontWeight: boldWeight(Platform.OS), fontVariant: ['tabular-nums'], color: colors.text },
  tape: {
    height: 76,
    flexDirection: 'row',
    gap: 3,
    marginTop: theme.spacing.sm,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.fill,
  },
  segment: { flexBasis: 0, minWidth: 14, overflow: 'hidden' },
  plain: { backgroundColor: colors.tintFill },
  free: { flexBasis: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  center: { textAlign: 'center' },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: colors.text },
  axis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  macros: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
  },
  stacked: { flexDirection: 'column' },
  cell: { flex: 1 },
  wideCell: { flex: 1.6 },
  name: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.protein },
  track: { height: 6, borderRadius: 3, marginTop: theme.spacing.xs, overflow: 'hidden', backgroundColor: colors.fill },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.protein },
  missing: { marginTop: theme.spacing.sm },
}));
