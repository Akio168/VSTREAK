import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { monthLabel, monthOf } from '@/core/dates';
import { href } from '@/core/href';
import { formatMoney } from '@/core/money/amount';
import { useCurrency } from '@/core/money/useCurrency';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { usePendingRowIds, useSyncStatus } from '@/core/offline/syncStatus';
import { useToday } from '@/core/useToday';
import { listEntries } from '@/modules/money/api';
import { EarnedAndSpent, MonthPace, WhereItWent } from '@/modules/money/components/Charts';
import { EntryRow } from '@/modules/money/components/EntryRow';
import { LoadState } from '@/modules/money/components/LoadState';
import { SummaryCard } from '@/modules/money/components/SummaryCard';
import { useBudgets } from '@/modules/money/hooks/useBudgets';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';
import { useSpending } from '@/modules/money/hooks/useSpending';
import type { Period } from '@/modules/money/types';
import { Card } from '@/ui/Card';
import { FloatingButton } from '@/ui/FloatingButton';
import { icons } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const PERIODS: readonly { value: Period; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'sixMonths', label: '6 months' },
  { value: 'year', label: 'Year' },
];
const RECENT = 5;

export function MoneyHome() {
  const styles = useStyles();
  const router = useRouter();
  const [period, setPeriod] = useState<Period>('month');
  const { today } = useToday();
  const currency = useCurrency();
  const { data: entries } = useEntries();
  const { data: budgets } = useBudgets();
  const { data: summary } = useSpending(period);
  const load = useMoneyLoad();
  const { paused } = useSyncStatus();
  const waiting = usePendingRowIds('money_entries');
  const open = (path: string) => router.push(href(path));

  // Nothing in any currency: with entries elsewhere the screen says they are not counted.
  const empty = summary !== undefined && entries?.length === 0;
  const budget = budgets?.find((b) => b.currency === currency)?.monthlyMinor ?? null;
  const others = summary?.otherCurrencyEntries ?? 0;

  return (
    <Screen home floating={<FloatingButton title="Add entry" icon={icons.plus} onPress={() => open('/money/add')} />}>
      <ScreenHeader
        eyebrow={today ? monthLabel(monthOf(today)) : undefined}
        title="Money"
        onProfile={() => open('/settings')}
      />
      {paused > 0 ? <SyncIndicator /> : null}
      {summary && load.outdated ? (
        <Card style={styles.outdated}>
          <Text variant="footnote" tone="muted" style={styles.grow}>
            Couldn’t refresh. Showing what is saved.
          </Text>
          <LinkButton title="Retry" onPress={load.retry} />
        </Card>
      ) : null}

      {empty ? (
        <>
          <Card style={styles.empty}>
            <Text variant="headline" style={styles.center}>
              Nothing logged yet
            </Text>
            <Text variant="footnote" tone="muted" style={styles.center}>
              Add what you spend or earn to see your month.
            </Text>
          </Card>
          <List>
            {budget === null ? (
              <ListRow title="Set a monthly budget" strong onPress={() => open('/money/budget')} />
            ) : (
              <ListRow title="Monthly budget" value={formatMoney(budget, currency)} onPress={() => open('/money/budget')} />
            )}
          </List>
        </>
      ) : (
        <>
          {summary || !load.failed ? (
            <SegmentedControl label="Period" options={PERIODS} value={period} onChange={setPeriod} />
          ) : null}
          {!summary || !entries || !today ? (
            <LoadState failed={load.failed} what="money" retry={load.retry} />
          ) : (
            <>
              <View style={styles.section}>
                <SummaryCard summary={summary} onBudget={() => open('/money/budget')} />
                {others > 0 ? (
                  <Text variant="footnote" tone="muted" style={styles.note}>
                    {others === 1
                      ? '1 entry in another currency is not counted.'
                      : `${others} entries in other currencies are not counted.`}
                  </Text>
                ) : null}
              </View>
              <EarnedAndSpent summary={summary} />
              {summary.pace ? <MonthPace pace={summary.pace} currency={summary.currency} today={today} /> : null}
              <WhereItWent summary={summary} />
              <View style={styles.section}>
                <SectionHeader
                  title="Recent"
                  action={{ label: 'All', accessibilityLabel: 'All entries', onPress: () => open('/money/all') }}
                />
                <List>
                  {listEntries(entries, { limit: RECENT }).map((e) => (
                    <EntryRow
                      key={e.id}
                      entry={e}
                      today={today}
                      waiting={waiting.has(e.id)}
                      onPress={() => open(`/money/entry/${e.id}`)}
                    />
                  ))}
                </List>
              </View>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
  outdated: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingVertical: theme.spacing.xs },
  grow: { flexGrow: 1, flexShrink: 1 },
  empty: { paddingVertical: theme.spacing.xl },
  center: { textAlign: 'center' },
  note: { paddingHorizontal: theme.spacing.xs },
}));
