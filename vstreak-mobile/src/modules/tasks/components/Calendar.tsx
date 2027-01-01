import { Pressable, View } from 'react-native';
import { longDate, monthLabel, monthOf } from '@/core/dates';
import { calendarRows, WEEKDAY_NAMES, weekTitle, type CalendarMode } from '@/modules/tasks/components/format';
import { DayMarkIcon } from '@/modules/tasks/components/DayMarkIcon';
import { useWeekInset } from '@/modules/tasks/components/useWeekInset';
import type { DayMark } from '@/modules/tasks/types';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme, useTheme } from '@/ui/theme';

const MARK_NAMES = { won: 'Won', done: 'Done', planned: 'Open', missed: 'Missed' } as const;

type Props = {
  mode: CalendarMode;
  selected: string;
  today: string;
  /** Empty while the tasks load. */
  marks: Record<string, DayMark>;
  onSelect: (localDate: string) => void;
  /** Null when there is nothing earlier to show. */
  onPrevious: (() => void) | null;
  onNext: () => void;
  /** The first day that can be chosen. */
  first: string;
};

export function Calendar({ mode, selected, today, marks, onSelect, onPrevious, onNext, first }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const inset = useWeekInset();
  const arrow = (label: string, icon: typeof icons.back | typeof icons.chevron, onPress: (() => void) | null) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      style={({ pressed }) => [styles.arrow, (pressed || !onPress) && styles.dim]}
    >
      <Icon icon={icon} size={20} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={{ marginHorizontal: inset }}>
      <View style={styles.pager}>
        {arrow(`Previous ${mode}`, icons.back, onPrevious)}
        <Text variant="headline" style={styles.title} maxFontSizeMultiplier={1.35} accessibilityRole="header">
          {mode === 'week' ? weekTitle(selected, today) : monthLabel(monthOf(selected))}
        </Text>
        {arrow(`Next ${mode}`, icons.chevron, onNext)}
      </View>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAY_NAMES.map((name) => (
          <View key={name} style={styles.column}>
            <Text variant="caption" tone="muted" style={styles.weekday} maxFontSizeMultiplier={1.6}>
              {name[0]}
            </Text>
          </View>
        ))}
      </View>
      {calendarRows(mode, selected).map((week, i) => (
        <View key={i} style={styles.row}>
          {week.map((date, j) => {
            if (!date) return <View key={j} style={styles.column} />;
            const on = date === selected;
            const mark = marks[date] ?? 'none';
            const early = date < first;
            // A round day of the week shows how it went in place of its number. A planned one keeps both.
            const round = mode === 'week';
            const past = round && mark !== 'none' && mark !== 'planned';
            return (
              <View key={date} style={styles.column}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[longDate(date), date === today ? 'today' : null, mark === 'none' ? null : MARK_NAMES[mark]]
                    .filter(Boolean)
                    .join(', ')}
                  accessibilityState={{ selected: on, disabled: early }}
                  disabled={early}
                  onPress={() => onSelect(date)}
                  style={({ pressed }) => [
                    styles.cell,
                    round && styles.round,
                    date === today && !on && styles.today,
                    on && styles.selected,
                    (pressed || early) && styles.dim,
                  ]}
                >
                  {past ? null : (
                    <Text variant="headline" tone={on ? 'onTint' : 'default'} maxFontSizeMultiplier={1.35}>
                      {Number(date.slice(8))}
                    </Text>
                  )}
                  {round && mark === 'none' ? null : <DayMarkIcon mark={mark} selected={on} size={past ? 18 : undefined} />}
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
      {mode === 'month' ? (
        <View style={styles.key}>
          {(['won', 'done', 'planned', 'missed'] as const).map((mark) => (
            <View key={mark} style={styles.keyItem}>
              <DayMarkIcon mark={mark} />
              <Text variant="caption" tone="muted" maxFontSizeMultiplier={1.6}>
                {MARK_NAMES[mark]}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  pager: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  row: { flexDirection: 'row', marginTop: theme.spacing.xs },
  column: { flex: 1, alignItems: 'center' },
  weekday: { fontFamily: fonts.semibold },
  cell: {
    width: 44,
    minHeight: 52,
    paddingVertical: 5,
    borderRadius: theme.radius.tile,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  },
  round: { height: 44, minHeight: 44, paddingVertical: 0, borderRadius: 22, backgroundColor: colors.fill, gap: 0 },
  today: { borderColor: colors.textMuted },
  selected: { backgroundColor: colors.tintFill },
  dim: { opacity: 0.4 },
  key: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: theme.spacing.md, marginTop: theme.spacing.sm },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
