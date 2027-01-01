import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { longDate } from '@/core/dates';
import { useWeekNumbers, useWeekSummary } from '@/modules/gym/hooks/useWeekSummary';
import { href } from '@/modules/gym/href';
import { setCount, trained } from '@/modules/gym/widgets/dayText';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme } from '@/ui/theme';

const BAR = 80;
const STUB = 8;
// The letters sit under bars of a fixed width.
const MAX_LETTER_SCALE = 1.4;

/** This week's sets, training days and calories, with a bar for each day. */
export function WeekCard() {
  const styles = useStyles();
  const router = useRouter();
  const week = useWeekSummary();
  const numbers = useWeekNumbers();
  if (!week) return <LoadingCard />;

  const days = week.days.filter(trained).length;
  const most = Math.max(1, ...week.days.map((d) => d.workingSets));
  const kcal = numbers && numbers.missing !== 'all' ? Math.round(numbers.kcal) : 0;

  return (
    <Card style={styles.card}>
      <View accessible>
        <Text variant="largeTitle">{setCount(week.days.reduce((sum, d) => sum + d.workingSets, 0))}</Text>
        <Text variant="footnote" tone="muted">
          {[`${days} training ${days === 1 ? 'day' : 'days'}`, kcal > 0 ? `${grouped(kcal)} kcal` : null].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Sets each day: ${week.days.map((d) => `${longDate(d.localDate).split(' ')[0]} ${d.workingSets}`).join(', ')}`}
        style={styles.bars}
      >
        {week.days.map((d) => (
          <View key={d.localDate} style={styles.column}>
            <View
              style={[styles.bar, { height: Math.max(STUB, (d.workingSets / most) * BAR) }, trained(d) && styles.trained]}
            />
            <Text variant="caption" tone="muted" style={styles.letter} maxFontSizeMultiplier={MAX_LETTER_SCALE}>
              {longDate(d.localDate).charAt(0)}
            </Text>
          </View>
        ))}
      </View>
      {numbers?.missing === 'some' ? (
        <Text variant="footnote" tone="muted">
          Some workouts are not counted in calories
        </Text>
      ) : null}
      {numbers?.missing === 'all' ? (
        <LinkButton title="Add your bodyweight" onPress={() => router.push(href('/body-stats'))} />
      ) : null}
    </Card>
  );
}

const useStyles = createStyles(({ colors }) => ({
  card: { padding: theme.spacing.gutter, gap: theme.spacing.md },
  letter: { fontFamily: fonts.semibold },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  column: { alignItems: 'center', gap: theme.spacing.xs },
  bar: { width: 28, borderRadius: theme.spacing.sm, backgroundColor: colors.fill },
  trained: { backgroundColor: colors.muscle },
}));
