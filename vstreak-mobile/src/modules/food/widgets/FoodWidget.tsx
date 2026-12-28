import { useRouter } from 'expo-router';
import { View, type ColorValue } from 'react-native';
import { href } from '@/core/href';
import { useFoodDay } from '@/modules/food/hooks/useFoodDay';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import { usePhotoCleanup } from '@/modules/food/hooks/usePhotoCleanup';
import { progressOf } from '@/modules/food/totals';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { Icon, icons } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { Meter } from '@/ui/Meter';
import { Ring } from '@/ui/Ring';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// The ring does not grow, so the text inside it stops early.
const RING_GROWTH = 1.2;

function Name({ label, color }: { label: string; color: ColorValue }) {
  const styles = useStyles();
  return (
    <View style={styles.name}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="footnote" tone="muted">
        {label}
      </Text>
    </View>
  );
}

/** What is left of today's calories as a ring, with what was eaten and the protein beside it. */
export function FoodWidget() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const large = useLargeText();
  const day = useFoodDay();
  const { data: settings } = useFoodSettings();
  const load = useFoodLoad();
  // Mounted here because the dashboard is always the first screen.
  usePhotoCleanup();

  if (!day || !settings) {
    return (
      <Card>
        {load.failed ? (
          <>
            <Text tone="muted">Couldn’t load your food. Check your connection.</Text>
            <Button title="Retry" variant="ghost" onPress={load.retry} />
          </>
        ) : (
          <Text tone="muted">Loading…</Text>
        )}
      </Card>
    );
  }

  const { totals } = day;
  const { kcalTarget, proteinTargetG } = settings;
  const setTargets =
    kcalTarget === null && proteinTargetG === null ? (
      <LinkButton title="Set targets" onPress={() => router.push(href('/food/targets'), { withAnchor: true })} />
    ) : null;

  // One message and no zeros. The dashboard's own button, below, logs the meal.
  if (day.meals.length === 0) {
    const goals = [
      kcalTarget === null ? null : `${grouped(kcalTarget)} kcal`,
      proteinTargetG === null ? null : `${grouped(proteinTargetG)} g protein`,
    ].filter(Boolean);
    return (
      <Card style={[styles.card, styles.empty]}>
        <Icon icon={icons.camera} size={36} color={colors.text} />
        <Text variant="headline" style={styles.text}>
          No meals yet today
        </Text>
        <Text variant="footnote" tone="muted" style={styles.text}>
          {goals.length === 0 ? 'Log your first meal with the camera.' : `Log your first meal towards ${goals.join(' and ')}.`}
        </Text>
        {setTargets}
      </Card>
    );
  }

  const calories = kcalTarget === null ? null : progressOf(totals.kcal, kcalTarget);
  const [figure, unit] = !calories
    ? [totals.kcal, 'kcal eaten']
    : calories.over > 0
      ? [calories.over, 'kcal over']
      : [calories.left, 'kcal left'];
  // With no value at all there is no sum, and a zero would claim there is one.
  const items = day.meals.flatMap((meal) => meal.items);
  const unknownProtein = items.length > 0 && items.every((item) => item.proteinG === null);
  const protein = unknownProtein ? '–' : `${grouped(totals.proteinG)} g`;
  const estimated = totals.isEstimate ? ' · estimated' : '';

  return (
    <Card style={styles.card}>
      <View testID="food-hero" style={[styles.hero, large && styles.stacked]}>
        <Ring testID="ring-kcal" fraction={calories?.fraction ?? 0} color={colors.calories}>
          <View accessible style={styles.centre}>
            <Text variant="largeTitle" style={styles.numeric} maxFontSizeMultiplier={RING_GROWTH}>
              {grouped(figure)}
            </Text>
            <Text variant="footnote" tone="muted" maxFontSizeMultiplier={RING_GROWTH}>
              {unit}
            </Text>
          </View>
        </Ring>
        <View style={[styles.stats, large ? styles.under : styles.beside]}>
          {kcalTarget === null ? null : (
            <View accessible>
              <Name label={`Eaten${estimated}`} color={colors.calories} />
              <Text variant="heading" style={styles.numeric}>
                {grouped(totals.kcal)}
                <Text variant="footnote" tone="muted">{` of ${grouped(kcalTarget)}`}</Text>
              </Text>
            </View>
          )}
          <View accessible style={styles.protein}>
            <Name label={`Protein${kcalTarget === null ? estimated : ''}`} color={colors.protein} />
            <Text variant="heading" style={styles.numeric}>
              {protein}
              {proteinTargetG === null ? null : <Text variant="footnote" tone="muted">{` of ${grouped(proteinTargetG)}`}</Text>}
            </Text>
            {proteinTargetG === null ? null : (
              <Meter testID="bar-protein" fraction={totals.proteinG / proteinTargetG} color={colors.protein} />
            )}
          </View>
        </View>
      </View>
      {totals.incomplete.includes('proteinG') ? (
        <Text variant="footnote" tone="muted">
          Some foods have no protein value
        </Text>
      ) : null}
      {setTargets}
    </Card>
  );
}

const useStyles = createStyles(() => ({
  card: { padding: theme.spacing.lg - theme.spacing.xs },
  hero: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg - theme.spacing.xs },
  stacked: { flexDirection: 'column' },
  empty: { alignItems: 'center' },
  text: { textAlign: 'center' },
  centre: { alignItems: 'center' },
  stats: { gap: theme.spacing.md },
  beside: { flex: 1 },
  under: { alignSelf: 'stretch' },
  protein: { gap: theme.spacing.xs },
  name: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  numeric: { fontVariant: ['tabular-nums'] },
}));
