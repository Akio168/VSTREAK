import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { monthLabel, monthOf } from '@/core/dates';
import { href } from '@/core/href';
import { usePendingRowIds } from '@/core/offline/syncStatus';
import { useToday } from '@/core/useToday';
import { listEntries } from '@/modules/money/api';
import { EntryCardRow } from '@/modules/money/components/EntryRow';
import { LoadState } from '@/modules/money/components/LoadState';
import { OutdatedNotice } from '@/modules/money/components/OutdatedNotice';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';
import type { Entry } from '@/modules/money/types';
import { Card } from '@/ui/Card';
import { ListScreen } from '@/ui/ListScreen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

type Item = { month: string } | { entry: Entry; first: boolean; last: boolean };

/** Newest first, with a heading before each month. */
function byMonth(entries: readonly Entry[]): Item[] {
  const sorted = listEntries(entries);
  return sorted.flatMap((entry, i) => {
    const month = monthOf(entry.localDate);
    const first = i === 0 || monthOf(sorted[i - 1].localDate) !== month;
    const last = i === sorted.length - 1 || monthOf(sorted[i + 1].localDate) !== month;
    const row = { entry, first, last };
    return first ? [{ month }, row] : [row];
  });
}

export function AllEntries() {
  const styles = useStyles();
  const router = useRouter();
  const { today } = useToday();
  const { data } = useEntries();
  const load = useMoneyLoad();
  const waiting = usePendingRowIds('money_entries');

  return (
    <ListScreen
      inStack
      data={data && today ? byMonth(data) : []}
      keyExtractor={(item) => ('month' in item ? item.month : item.entry.id)}
      renderItem={(item) =>
        'month' in item ? (
          <View style={styles.month}>
            <SectionHeader title={monthLabel(item.month)} />
          </View>
        ) : (
          <EntryCardRow
            entry={item.entry}
            first={item.first}
            last={item.last}
            today={today!}
            waiting={waiting.has(item.entry.id)}
            onPress={() => router.push(href(`/money/entry/${item.entry.id}`))}
          />
        )
      }
      header={data && load.outdated ? <OutdatedNotice retry={load.retry} /> : <View />}
      empty={
        data && today ? (
          <Card style={styles.empty}>
            <Text variant="headline" style={styles.center}>
              No entries
            </Text>
            <Text variant="footnote" tone="muted" style={styles.center}>
              What you add in Money is listed here.
            </Text>
          </Card>
        ) : (
          <LoadState failed={load.failed} what="money" retry={load.retry} />
        )
      }
    />
  );
}

const useStyles = createStyles(() => ({
  month: { paddingTop: theme.spacing.md, paddingBottom: theme.spacing.sm },
  empty: { paddingVertical: theme.spacing.xl },
  center: { textAlign: 'center' },
}));
