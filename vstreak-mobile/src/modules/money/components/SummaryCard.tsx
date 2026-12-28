import { Pressable, View } from 'react-native';
import { formatMoney } from '@/core/money/amount';
import type { SpendingSummary } from '@/modules/money/types';
import { Card } from '@/ui/Card';
import { Chevron } from '@/ui/List';
import { Meter } from '@/ui/Meter';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// Big figures and stat figures stop growing here, so that each stays on one line.
const MAX_HERO_SCALE = 1.35;
const MAX_STAT_SCALE = 2.4;

/** The top card: what is left of the budget, or for longer periods what was earned less what was spent. */
export function SummaryCard({ summary, onBudget }: { summary: SpendingSummary; onBudget: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const { period, currency, earned, spent, budget, left } = summary;
  const month = period === 'month';
  const over = left !== null && left < 0;
  const money = (minor: number) => formatMoney(minor, currency);
  const label = !month ? 'Earned minus spent' : left === null ? 'Spent this month' : over ? 'Over budget by' : 'Left to spend';
  const figure = money(!month ? earned - spent : left === null ? spent : Math.abs(left));

  const stat = (name: string, value: number) => (
    <View accessible accessibilityLabel={`${name} ${money(value)}`} style={!large && styles.stat}>
      <Text variant="subhead" tone="muted">
        {name}
      </Text>
      <Text variant="stat" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={MAX_STAT_SCALE}>
        {money(value)}
      </Text>
    </View>
  );

  return (
    <Card style={styles.card}>
      <View accessible accessibilityLabel={`${label} ${figure}`}>
        <Text variant="subhead" tone={over ? 'danger' : 'muted'}>
          {label}
        </Text>
        <Text
          variant="display"
          tone={over ? 'danger' : 'default'}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_HERO_SCALE}
          style={styles.figure}
        >
          {figure}
        </Text>
      </View>
      {month && budget !== null ? (
        <Meter testID="budget-meter" fraction={spent / budget} color={over ? colors.danger : colors.money} height={10} />
      ) : null}
      <View style={large ? styles.stacked : styles.stats}>
        {stat('Earned', earned)}
        {month && budget === null ? null : stat('Spent', spent)}
      </View>
      {month ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={budget === null ? 'Set a monthly budget' : `Monthly budget, ${money(budget)}`}
          onPress={onBudget}
          style={({ pressed }) => [styles.budget, pressed && styles.pressed]}
        >
          <Text variant={budget === null ? 'headline' : 'body'} style={styles.budgetLabel}>
            {budget === null ? 'Set a monthly budget' : 'Monthly budget'}
          </Text>
          {budget === null ? null : <Text variant="headline">{money(budget)}</Text>}
          <Chevron />
        </Pressable>
      ) : null}
    </Card>
  );
}

const useStyles = createStyles(({ colors }) => ({
  card: { padding: theme.spacing.gutter, gap: theme.spacing.md },
  figure: { fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', gap: theme.spacing.md },
  stacked: { gap: theme.spacing.sm },
  stat: { flex: 1 },
  budget: {
    minHeight: 44,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    marginBottom: -theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  budgetLabel: { flexGrow: 1, flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
