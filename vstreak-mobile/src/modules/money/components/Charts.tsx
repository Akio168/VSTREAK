import { View } from 'react-native';
import { monthOf, monthRange, shortDate, shortMonth } from '@/core/dates';
import { formatMoney } from '@/core/money/amount';
import { categoryOf } from '@/modules/money/categories';
import type { Pace, SpendingSummary } from '@/modules/money/types';
import { Card } from '@/ui/Card';
import { PaceChart } from '@/ui/charts/PaceChart';
import { PairedBars } from '@/ui/charts/PairedBars';
import { Meter } from '@/ui/Meter';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

export function EarnedAndSpent({ summary }: { summary: SpendingSummary }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const money = (minor: number) => formatMoney(minor, summary.currency);
  return (
    <View style={styles.section}>
      <SectionHeader title="Earned and spent" note={summary.period === 'month' ? 'Last 6 months' : undefined} />
      <Card>
        <PairedBars
          data={summary.months.map((m) => ({ label: shortMonth(m.month), a: m.earned, b: m.spent }))}
          aName="Earned"
          bName="Spent"
          aColor={colors.text}
          bColor={colors.money}
          format={money}
          summary={`Earned and spent by month. ${summary.months
            .map((m) => `${shortMonth(m.month)}: earned ${money(m.earned)}, spent ${money(m.spent)}`)
            .join('. ')}.`}
        />
      </Card>
    </View>
  );
}

export function MonthPace({ pace, currency, today }: { pace: Pace; currency: string; today: string }) {
  const styles = useStyles();
  const money = (minor: number) => formatMoney(minor, currency);
  const month = monthOf(today);
  const { start, end } = monthRange(month);
  const verdict = `${money(Math.abs(pace.difference))} ${pace.difference >= 0 ? 'under' : 'over'} pace`;
  const spent = pace.daily.at(-1)?.spent ?? 0;
  return (
    <View style={styles.section}>
      <SectionHeader title="This month’s pace" />
      <Card>
        <PaceChart
          daily={pace.daily}
          days={pace.days}
          budget={pace.budget}
          startLabel={shortDate(start, today)}
          endLabel={shortDate(end, today)}
          summary={`Spent ${money(spent)} of ${money(pace.budget)} by day ${pace.daily.length} of ${pace.days}.`}
        />
        <Text variant="headline">{verdict}</Text>
      </Card>
    </View>
  );
}

/** Expenses by category, each bar measured against the largest. Other goes last. */
export function WhereItWent({ summary }: { summary: SpendingSummary }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const rows = [...summary.categories].sort((a, b) => Number(a.category === 'other') - Number(b.category === 'other'));
  const largest = Math.max(...rows.map((r) => r.spent));
  return (
    <View style={styles.section}>
      <SectionHeader title="Where it went" />
      <Card style={styles.categories}>
        {rows.length === 0 ? (
          <Text variant="footnote" tone="muted">
            {summary.period === 'month' ? 'No spending this month.' : 'No spending in these months.'}
          </Text>
        ) : (
          rows.map((row) => {
            const { name } = categoryOf('expense', row.category);
            const amount = formatMoney(row.spent, summary.currency);
            return (
              <View key={row.category} accessible accessibilityLabel={`${name} ${amount}`} style={styles.category}>
                <View style={styles.line}>
                  <Text>{name}</Text>
                  <Text variant="headline">{amount}</Text>
                </View>
                <Meter fraction={row.spent / largest} color={colors.money} />
              </View>
            );
          })
        )}
      </Card>
    </View>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
  categories: { padding: theme.spacing.gutter, gap: theme.spacing.md },
  category: { gap: theme.spacing.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: theme.spacing.sm },
}));
