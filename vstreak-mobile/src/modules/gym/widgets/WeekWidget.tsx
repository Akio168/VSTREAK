import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { longDate } from '@/core/dates';
import { useWeekSummary } from '@/modules/gym/hooks/useWeekSummary';
import type { WeekDay } from '@/modules/gym/week';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { muscleGroupLabel } from '@/ui/bodyGroups';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// Seven circles share the width, so their text stops growing here. The details below scale fully.
const MAX_DAY_SCALE = 1.4;

const trained = (day: WeekDay) => day.workingSets > 0 || day.durationMs > 0;
const setCount = (sets: number) => `${sets} ${sets === 1 ? 'set' : 'sets'}`;
const weekday = (day: WeekDay) => longDate(day.localDate).split(' ')[0];

function duration(ms: number): string | null {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function sentence(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const spokenDay = (day: WeekDay) =>
  [
    longDate(day.localDate),
    day.isToday ? 'today' : null,
    trained(day) ? setCount(day.workingSets) : day.isFuture ? 'still to come' : day.isToday ? 'nothing logged yet' : 'rest day',
  ]
    .filter(Boolean)
    .join(', ');

function DayDetail({ day, nameOf }: { day: WeekDay; nameOf: (exerciseId: string) => string }) {
  const styles = useStyles();
  const groups = sentence(day.topGroups.map((g, i) => (i === 0 ? muscleGroupLabel(g) : muscleGroupLabel(g).toLowerCase())));
  const records = day.recordExerciseIds.map(nameOf);
  const line = trained(day)
    ? [groups, setCount(day.workingSets), duration(day.durationMs)].filter(Boolean).join(' · ')
    : day.isFuture
      ? 'Still to come'
      : day.isToday
        ? 'Nothing logged yet'
        : 'Rest day';
  return (
    <View accessible accessibilityLiveRegion="polite" style={styles.detail}>
      <Text variant="headline">{day.isToday ? 'Today' : weekday(day)}</Text>
      <Text variant="footnote" tone="muted">
        {line}
      </Text>
      {records.length > 0 ? (
        <Text variant="footnote" tone="accent">{`${sentence(records)} ${records.length === 1 ? 'record' : 'records'}`}</Text>
      ) : null}
    </View>
  );
}

/** Monday to Sunday; pressing a day shows what was done. */
export function WeekWidget() {
  const styles = useStyles();
  const week = useWeekSummary();
  // Null means today, so that the selection moves on with the date.
  const [picked, setPicked] = useState<string | null>(null);
  if (!week) return <LoadingCard />;
  const selected = week.days.find((d) => d.localDate === picked) ?? week.days.find((d) => d.isToday) ?? week.days[0];

  return (
    <Card>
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
              style={({ pressed }) => [styles.day, pressed && styles.pressed]}
            >
              <Text
                variant="caption"
                tone={on ? 'default' : 'muted'}
                maxFontSizeMultiplier={MAX_DAY_SCALE}
                style={on && styles.bold}
              >
                {weekday(day).charAt(0)}
              </Text>
              {/* Filled: trained. Ring: today. A second, darker ring marks a chosen day that is not today. */}
              <View
                testID={`dot-${day.localDate}`}
                style={[styles.dot, trained(day) && styles.trained, on && styles.chosen, day.isToday && styles.today]}
              >
                <Text
                  variant="label"
                  tone={trained(day) ? 'onTint' : 'default'}
                  maxFontSizeMultiplier={MAX_DAY_SCALE}
                  style={!trained(day) && styles.regular}
                >
                  {Number(day.localDate.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <DayDetail day={selected} nameOf={week.nameOf} />
    </Card>
  );
}

const DOT = 34;

const useStyles = createStyles(({ colors }) => ({
  days: { flexDirection: 'row' },
  day: { flex: 1, minHeight: 44, alignItems: 'center', gap: 6, paddingBottom: theme.spacing.xs },
  dot: {
    minWidth: DOT,
    minHeight: DOT,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  trained: { backgroundColor: colors.tintFill },
  chosen: { outlineWidth: 2, outlineOffset: 2, outlineColor: colors.text },
  today: { outlineWidth: 2, outlineOffset: 2, outlineColor: colors.tint },
  bold: { fontWeight: '600' },
  regular: { fontWeight: '400' },
  detail: {
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
    paddingTop: theme.spacing.sm,
    gap: 2,
  },
  pressed: { opacity: 0.6 },
}));
