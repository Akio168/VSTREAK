import { Pressable, StyleSheet, View } from 'react-native';
import { dayLabel, shortDate } from '@/core/dates';
import { formatMoney } from '@/core/money/amount';
import { categoryOf } from '@/modules/money/categories';
import type { Entry } from '@/modules/money/types';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

const TILES: Record<string, (typeof icons)[keyof typeof icons]> = { food: icons.food, health: icons.gym };

export const entryIcon = (entry: Entry) => TILES[entry.kind === 'expense' ? entry.category : ''] ?? icons.money;

export const entryName = (entry: Entry): string => entry.title || categoryOf(entry.kind, entry.category).name;

/** In its own currency, with a plus for income. */
export const entryAmount = (entry: Entry): string =>
  `${entry.kind === 'income' ? '+' : ''}${formatMoney(entry.amountMinor, entry.currency)}`;

/** "Today", "Yesterday", otherwise "26 Dec". */
export function entryDay(entry: Entry, today: string): string {
  const day = dayLabel(entry.localDate, today);
  return day === 'Today' || day === 'Yesterday' ? day : shortDate(entry.localDate, today);
}

function entryDetail(entry: Entry, today: string, waiting: boolean): string {
  return [
    entryDay(entry, today),
    entry.source === 'meal' ? 'From your meal log' : categoryOf(entry.kind, entry.category).name,
    waiting ? 'Waiting to sync' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

type Props = { entry: Entry; today: string; waiting: boolean; onPress: () => void };

/** One entry. At large text the amount goes under the name and the tile is left out. */
export function EntryRow({ entry, today, waiting, onPress }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const name = entryName(entry);
  const amount = entryAmount(entry);
  const detail = entryDetail(entry, today, waiting);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${amount}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, large && styles.stacked, pressed && styles.pressed]}
    >
      {large ? null : (
        <View style={styles.tile}>
          <Icon icon={entryIcon(entry)} color={colors.text} />
        </View>
      )}
      <View style={!large && styles.titles}>
        <Text variant="headline">{name}</Text>
        <Text variant="footnote" tone="muted">
          {detail}
        </Text>
      </View>
      <Text style={styles.amount}>{amount}</Text>
    </Pressable>
  );
}

/** A row of a long list, drawn so that the rows of one month make one card. */
export function EntryCardRow({ first, last, ...props }: Props & { first: boolean; last: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.card, first && styles.first, last && styles.last]}>
      {first ? null : <View style={styles.separator} />}
      <EntryRow {...props} />
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: theme.spacing.xs },
  pressed: { backgroundColor: colors.fill },
  tile: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.sm,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { flex: 1 },
  amount: { fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.card, overflow: 'hidden' },
  first: { borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg },
  last: { borderBottomLeftRadius: theme.radius.lg, borderBottomRightRadius: theme.radius.lg },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: theme.spacing.md, backgroundColor: colors.separator },
}));
