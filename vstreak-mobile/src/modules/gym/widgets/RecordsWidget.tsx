import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { dayLabel } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { bestNote, bestValue, recordNote, recordValue } from '@/modules/gym/describe';
import { useRecords, type Records } from '@/modules/gym/hooks/useRecords';
import { useToday } from '@/modules/gym/hooks/useToday';
import { formatWeight, type WeightUnit } from '@/modules/gym/units';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { Card } from '@/ui/Card';
import { describeTrend } from '@/ui/charts/describe';
import { LineChart } from '@/ui/charts/LineChart';
import { DisclosureRow, List } from '@/ui/List';
import { SectionHeader } from '@/ui/SectionHeader';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const TABS = [
  { value: 'week', label: 'This week' },
  { value: 'all', label: 'All-time best' },
] as const;
type Tab = (typeof TABS)[number]['value'];

const SHOWN = 5;

// Mounted only while its row is open, so the history is filtered for that exercise alone.
function RecordChart({ exerciseId, seriesOf, unit }: { exerciseId: string; seriesOf: Records['seriesOf']; unit: WeightUnit }) {
  const { kind, points } = seriesOf(exerciseId);
  const name = kind === 'weighted' ? 'Estimated 1RM' : 'Best reps per day';
  const value = (v: number) => (kind === 'weighted' ? formatWeight(v, unit) : `${v} reps`);
  return (
    <>
      <Text variant="footnote" tone="muted">
        {name}
      </Text>
      <LineChart points={points} format={value} summary={describeTrend(name, points, value)} emptyText="Log a few more sets to see a trend" />
    </>
  );
}

/** This week's records, or the best set of every exercise. */
export function RecordsWidget() {
  const styles = useStyles();
  const records = useRecords();
  const { today } = useToday();
  const { data: profile } = useProfile();
  const [tab, setTab] = useState<Tab>('week');
  const [showAll, setShowAll] = useState(false);
  const unit = profile?.weight_unit ?? 'kg';

  if (!records || !today) {
    return (
      <View style={styles.section}>
        <SectionHeader title="Records" />
        <LoadingCard />
      </View>
    );
  }

  const rows =
    tab === 'week'
      ? records.week.map((r) => ({ ...r, value: recordValue(r, unit), note: recordNote(r, unit) }))
      : records.allTime.map((r) => ({ ...r, value: bestValue(r, unit), note: bestNote(r, unit) }));
  const visible = tab === 'all' && !showAll ? rows.slice(0, SHOWN) : rows;
  const empty = records.allTime.length === 0 ? 'Log your first set to see your bests.' : 'No PRs yet this week.';

  return (
    <View style={styles.section}>
      <SectionHeader title="Records" />
      <SegmentedControl label="Records" options={TABS} value={tab} onChange={setTab} />
      {visible.length === 0 ? (
        <Card>
          <Text tone="muted">{empty}</Text>
        </Card>
      ) : (
        <List>
          {visible.map((row) => (
            // The tab is part of the key, so a row left open in one list is closed in the other.
            <DisclosureRow
              key={`${tab}-${row.exerciseId}`}
              title={records.nameOf(row.exerciseId)}
              subtitle={dayLabel(row.localDate, today)}
              value={row.value}
              note={row.note}
            >
              <RecordChart exerciseId={row.exerciseId} seriesOf={records.seriesOf} unit={unit} />
            </DisclosureRow>
          ))}
          {visible.length < rows.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAll(true)}
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}
            >
              <Text variant="headline" tone="accent">
                Show all
              </Text>
            </Pressable>
          ) : null}
        </List>
      )}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  section: { gap: theme.spacing.sm },
  more: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  pressed: { backgroundColor: colors.fill },
}));
