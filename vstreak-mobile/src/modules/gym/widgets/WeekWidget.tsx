import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { longDate } from '@/core/dates';
import { useWeekSummary } from '@/modules/gym/hooks/useWeekSummary';
import type { WeekDay } from '@/modules/gym/week';
import { duration, groupNames, sentence, setCount, trained } from '@/modules/gym/widgets/dayText';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme } from '@/ui/theme';

// Seven days share the width, so their text stops growing here. The details below scale fully.
const MAX_DAY_SCALE = 1.4;

const weekday = (day: WeekDay) => longDate(day.localDate).split(' ')[0];

const spokenDay = (day: WeekDay) =>
  [
    longDate(day.localDate),
    day.isToday ? 'today' : null,
    trained(day) ? setCount(day.workingSets) : day.isFuture ? 'still to come' : day.isToday ? 'nothing logged yet' : 'rest day',
  ]
    .filter(Boolean)
    .join(', ');

function DayDetail({ day, nameOf }: { day: WeekDay; nameOf: (exerciseId: string) => string }) {
  const records = day.recordExerciseIds.map(nameOf);
  const line = trained(day)
    ? [groupNames(day), setCount(day.workingSets), duration(day.durationMs)].filter(Boolean).join(' · ')
    : day.isFuture
      ? 'Still to come'
      : 'Rest day';
  return (
    <Card accessible accessibilityLiveRegion="polite">
      <Text variant="headline">{weekday(day)}</Text>
      <Text variant="footnote" tone="muted">
        {line}
      </Text>
      {records.length > 0 ? (
        <Text variant="footnote">{`${sentence(records)} ${records.length === 1 ? 'record' : 'records'}`}</Text>
      ) : null}
    </Card>
  );
}

/** Monday to Sunday. Training covers today, so only another day, once pressed, shows its details here. */
export function WeekWidget() {
  const styles = useStyles();
  const week = useWeekSummary();
  // Null means today, so that the selection moves on with the date.
  const [picked, setPicked] = useState<string | null>(null);
  if (!week) return <LoadingCard />;
  const selected = week.days.find((d) => d.localDate === picked) ?? week.days.find((d) => d.isToday) ?? week.days[0];

  return (
    <View style={styles.week}>
      <View style={styles.days}>
        {week.days.map((day) => {
          const on = day === selected;
          return (
            <Pressable
              key={day.localDate}
              accessibilityRole="button"
              accessibilityLabel={spokenDay(day)}
              accessibilityState={{ selected: on }}
              onPress={() => setPicked(day.isToday ? null : day.localDate)}
              style={({ pressed }) => [styles.day, day.isToday && styles.today, on && styles.chosen, pressed && styles.pressed]}
            >
              <Text
                variant="caption"
                tone={on ? 'onTint' : 'muted'}
                style={styles.letter}
                maxFontSizeMultiplier={MAX_DAY_SCALE}
              >
                {weekday(day).charAt(0)}
              </Text>
              <Text variant="headline" tone={on ? 'onTint' : 'default'} maxFontSizeMultiplier={MAX_DAY_SCALE}>
                {Number(day.localDate.slice(8))}
              </Text>
              {/* A dot marks a trained day; the label says so too. */}
              <View testID={`dot-${day.localDate}`} style={[styles.dot, trained(day) && styles.trained]} />
            </Pressable>
          );
        })}
      </View>
      {selected.isToday ? null : <DayDetail day={selected} nameOf={week.nameOf} />}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  week: { gap: theme.spacing.sm },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: {
    flex: 1,
    maxWidth: 44,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.tile,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  // Today keeps an edge while another day is chosen.
  today: { borderColor: colors.textMuted },
  chosen: { backgroundColor: colors.tintFill, borderColor: colors.tintFill },
  letter: { fontFamily: fonts.semibold },
  dot: { width: 6, height: 6, borderRadius: 3 },
  trained: { backgroundColor: colors.muscle },
  pressed: { opacity: 0.6 },
}));
