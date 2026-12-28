import { useRouter } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { BurnedTodayValue, type BurnedToday } from '@/core/energy/burnedToday';
import { href } from '@/core/href';
import { useFoodDay } from '@/modules/food/hooks/useFoodDay';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import { usePhotoCleanup } from '@/modules/food/hooks/usePhotoCleanup';
import { progressOf } from '@/modules/food/totals';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// From this text size the two numbers sit under each other.
const STACK_FONT_SCALE = 1.3;
// Larger than this, "bodyweight" would break inside the word.
const LINK_MAX_SCALE = 3;

function Link({ title, onPress, maxScale }: { title: string; onPress: () => void; maxScale?: number }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Text variant="headline" tone="accent" maxFontSizeMultiplier={maxScale}>
        {title}
      </Text>
    </Pressable>
  );
}

type MeasureProps = {
  id: 'kcal' | 'protein';
  label: string;
  unit: 'kcal' | 'g';
  eaten: number;
  target: number | null;
  isEstimate: boolean;
  note?: string;
};

/** One total, with its bar and what is left when there is a target. Read aloud as one item. */
function Measure({ id, label, unit, eaten, target, isEstimate, note }: MeasureProps) {
  const styles = useStyles();
  const amount = (value: number) => `${grouped(value)} ${unit}`;
  const progress = target === null ? null : progressOf(eaten, target);

  return (
    <View accessible style={styles.block}>
      <Text variant="footnote" tone="muted">
        {label}
      </Text>
      <View style={styles.total}>
        <Text variant="number">{amount(eaten)}</Text>
        {isEstimate ? (
          <Text variant="footnote" tone="muted">
            estimated
          </Text>
        ) : null}
      </View>
      {target !== null && progress ? (
        <>
          <Text variant="footnote" tone="muted">
            of {amount(target)}
          </Text>
          {/* The words around it say the same, so it is not read aloud. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>
            <View testID={`bar-${id}`} style={[styles.bar, id === 'protein' && styles.protein, { width: `${progress.fraction * 100}%` }]} />
          </View>
          <Text variant="label">
            {progress.over > 0 ? `${amount(progress.over)} over` : progress.left > 0 ? `${amount(progress.left)} left` : 'Target reached'}
          </Text>
        </>
      ) : null}
      {note ? (
        <Text variant="footnote" tone="muted">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

function Burned({ burned }: { burned: BurnedToday | null }) {
  const styles = useStyles();
  const router = useRouter();
  const label = (
    <Text variant="footnote" tone="muted">
      Burned in workouts
    </Text>
  );

  if (burned?.missing === 'all') {
    return (
      <View style={styles.block}>
        {label}
        <Link title="Add your bodyweight" maxScale={LINK_MAX_SCALE} onPress={() => router.push(href('/body-stats'))} />
      </View>
    );
  }

  const kcal = burned ? Math.round(burned.kcal) : 0;
  // With no workout the number is a known zero.
  const note = burned?.missing === 'some' ? 'Some workouts are not counted' : kcal > 0 ? 'approximate' : null;

  return (
    <View accessible style={styles.block}>
      {label}
      {!burned ? (
        <Text tone="muted">Loading…</Text>
      ) : (
        <>
          <Text variant="number">{`${grouped(kcal)} kcal`}</Text>
          {note ? (
            <Text variant="footnote" tone="muted">
              {note}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

/** What was eaten today against the targets, next to what was burned in workouts. */
export function FoodWidget() {
  const styles = useStyles();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const day = useFoodDay();
  const { data: settings } = useFoodSettings();
  const load = useFoodLoad();
  // Mounted here because the dashboard is always the first screen.
  usePhotoCleanup();

  if (!day || !settings) {
    return (
      <View style={styles.section}>
        <SectionHeader title="Food today" />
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
      </View>
    );
  }

  const { totals } = day;
  const { kcalTarget, proteinTargetG } = settings;
  const empty = day.meals.length === 0;
  const stacked = fontScale > STACK_FONT_SCALE;
  const column = !stacked && styles.column;
  // The links open over the Food list, so Back leads there.
  const open = (path: string) => router.push(href(path), { withAnchor: true });
  const addMeal = () => open('/food/add');

  return (
    <View style={styles.section}>
      <SectionHeader title="Food today" action={empty ? undefined : { label: 'Add meal', onPress: addMeal }} />
      <Card>
        <View testID="food-split" style={[styles.split, stacked && styles.stacked]}>
          <View style={column}>
            {empty ? (
              <View accessible style={styles.block}>
                <Text variant="footnote" tone="muted">
                  Eaten
                </Text>
                <Text>No meals yet today</Text>
              </View>
            ) : (
              <Measure
                id="kcal"
                label="Eaten"
                unit="kcal"
                eaten={totals.kcal}
                target={kcalTarget}
                isEstimate={totals.isEstimate}
              />
            )}
          </View>
          <BurnedTodayValue>
            {(burned) =>
              // Undefined: no module counts workouts, so there is no second column.
              burned === undefined ? null : (
                <View style={[column, stacked ? styles.under : styles.beside]}>
                  <Burned burned={burned} />
                </View>
              )
            }
          </BurnedTodayValue>
        </View>
        {empty ? null : (
          <View style={styles.rule}>
            <Measure
              id="protein"
              label="Protein"
              unit="g"
              eaten={totals.proteinG}
              target={proteinTargetG}
              isEstimate={totals.isEstimate}
              note={totals.incomplete.includes('proteinG') ? 'Some foods have no protein value' : undefined}
            />
          </View>
        )}
        {empty ? <Button title="Add meal" variant="ghost" onPress={addMeal} /> : null}
        {kcalTarget === null && proteinTargetG === null ? (
          <View style={styles.footer}>
            <Link title="Set targets" onPress={() => open('/food/targets')} />
          </View>
        ) : null}
      </Card>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  section: { gap: theme.spacing.sm },
  split: { flexDirection: 'row' },
  stacked: { flexDirection: 'column' },
  column: { flex: 1 },
  beside: {
    borderLeftWidth: 0.5,
    borderLeftColor: colors.separator,
    paddingLeft: theme.spacing.md - theme.spacing.xs,
    marginLeft: theme.spacing.md - theme.spacing.xs,
  },
  under: {
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
    paddingTop: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  block: { gap: theme.spacing.xs },
  // "estimated" moves under a number that leaves no room for it.
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: theme.spacing.xs },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.fill,
    overflow: 'hidden',
    marginVertical: theme.spacing.xs,
  },
  bar: { height: '100%', borderRadius: 4, backgroundColor: colors.calories },
  protein: { backgroundColor: colors.protein },
  rule: {
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
    paddingTop: theme.spacing.md - theme.spacing.xs,
    marginTop: theme.spacing.xs,
  },
  // The link's own height gives enough space below it.
  footer: { borderTopWidth: 0.5, borderTopColor: colors.separator, marginBottom: -theme.spacing.sm },
  link: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
