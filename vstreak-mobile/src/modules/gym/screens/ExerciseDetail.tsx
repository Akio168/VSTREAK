import { useMemo } from 'react';
import { Alert, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { dayLabel, localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { exerciseSeries } from '@/modules/gym/charts';
import { ExerciseDemoView } from '@/modules/gym/components/ExerciseDemoView';
import { RepDbCredit } from '@/modules/gym/components/RepDbCredit';
import { StatCard } from '@/modules/gym/components/StatCard';
import { demoFor } from '@/modules/gym/demos/demo';
import { equipmentLabel } from '@/modules/gym/exercises';
import { useCustomExercise } from '@/modules/gym/hooks/useCustomExercise';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useRegionMap } from '@/modules/gym/hooks/useRegionMap';
import { href } from '@/modules/gym/href';
import { exerciseSummary, heaviestSet } from '@/modules/gym/pr';
import { muscleTags } from '@/modules/gym/regionMap';
import type { GymSet } from '@/modules/gym/types';
import { formatWeight } from '@/modules/gym/units';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { describeTrend } from '@/ui/charts/describe';
import { LineChart } from '@/ui/charts/LineChart';
import { DisclosureRow, List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// Above this text size two cards side by side get too narrow for their numbers.
const STACK_FONT_SCALE = 1.3;

const repCount = (reps: number) => `${reps} ${reps === 1 ? 'rep' : 'reps'}`;

export function ExerciseDetail() {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { data: exercises } = useExercises();
  const { data: history } = useGymHistory();
  const { data: regions } = useRegionMap();
  const { data: profile } = useProfile();
  const { archive } = useCustomExercise();
  const unit = profile?.weight_unit ?? 'kg';
  const today = localDateString(new Date(), resolveTimeZone(profile?.timezone));
  const exercise = exercises?.find((e) => e.id === id);

  const sets = useMemo(
    () => (history ?? []).filter((s) => s.exerciseId === id).sort((a, b) => Date.parse(b.performedAt) - Date.parse(a.performedAt)),
    [history, id],
  );
  const summary = useMemo(() => (exercise ? exerciseSummary(exercise.kind, sets) : null), [exercise, sets]);
  const series = useMemo(() => (exercise ? exerciseSeries(exercise.kind, sets) : []), [exercise, sets]);
  const heaviest = useMemo(() => heaviestSet(sets), [sets]);

  if (!exercise || !summary) {
    return (
      <Screen>
        <Text tone="muted">{exercises === undefined ? 'Loading…' : 'Exercise not found.'}</Text>
      </Screen>
    );
  }

  const stacked = fontScale > STACK_FONT_SCALE;
  const weighted = exercise.kind === 'weighted';
  const demo = demoFor(exercise.slug);
  const tags = muscleTags(regions, exercise.id);
  const chartName = weighted ? 'Estimated 1RM' : 'Best reps per day';
  const chartValue = (v: number) => (weighted ? formatWeight(v, unit) : `${v} reps`);
  const setText = (s: GymSet) =>
    s.weightKg === null || s.weightKg === 0 ? repCount(s.reps) : `${formatWeight(s.weightKg, unit)} × ${s.reps}`;

  // A record without data is left out.
  const cards: { label: string; value: string }[] = [];
  if (weighted && summary.bestE1rm !== null) cards.push({ label: 'Est. 1RM', value: formatWeight(summary.bestE1rm, unit) });
  if (!weighted && summary.bestReps !== null) cards.push({ label: 'Best reps', value: String(summary.bestReps) });
  if (heaviest) cards.push({ label: 'Heaviest set', value: `${formatWeight(heaviest.weightKg, unit)} × ${heaviest.reps}` });
  // Not limited to weighted exercises: pull-ups and dips with added weight have rep maxes too.
  const { repMaxes } = summary;

  return (
    <Screen>
      <ExerciseDemoView name={exercise.name} demo={demo} />

      <View style={styles.tight}>
        <View>
          <Text variant="title" accessibilityRole="header">
            {exercise.name}
          </Text>
          <Text variant="footnote" tone="muted">
            {equipmentLabel(exercise.equipment)}
          </Text>
          {exercise.archived ? (
            <Text variant="footnote" tone="muted">
              Archived
            </Text>
          ) : null}
        </View>
        {tags.length > 0 ? (
          <View accessible accessibilityLabel={`Muscles: ${tags.join(', ')}`} style={styles.tags}>
            {tags.map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text variant="footnote">{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {exercise.archived ? null : (
        <Button title="Log a set" onPress={() => router.push(href(`/gym/log?exerciseId=${exercise.id}`))} />
      )}

      {history === undefined ? (
        <Text tone="muted">Loading…</Text>
      ) : sets.length === 0 ? (
        <Text tone="muted">No sets logged for this exercise yet.</Text>
      ) : (
        <>
          {cards.length > 0 || repMaxes.length > 0 ? (
            <View testID="records" style={styles.tight}>
              <SectionHeader title="Records" />
              {cards.length > 0 ? (
                <View style={[styles.cards, stacked && styles.stacked]}>
                  {cards.map((card) => (
                    // Equal widths only in a row: in a column a zero basis would flatten the cards.
                    <View key={card.label} style={!stacked && styles.column}>
                      <StatCard label={card.label} value={card.value} />
                    </View>
                  ))}
                </View>
              ) : null}
              {repMaxes.length > 0 ? (
                <List>
                  <DisclosureRow title="Rep maxes">
                    {repMaxes.map((r) => (
                      <Text key={r.reps} tone="muted">{`${repCount(r.reps)}: ${formatWeight(r.weightKg, unit)}`}</Text>
                    ))}
                  </DisclosureRow>
                </List>
              ) : null}
            </View>
          ) : null}

          <Card>
            <Text variant="label">{chartName}</Text>
            <LineChart
              points={series}
              format={chartValue}
              summary={describeTrend(chartName, series, chartValue)}
              emptyText="Log a few more sets to see a trend"
            />
          </Card>

          <View testID="recent-sets" style={styles.tight}>
            <SectionHeader title="Recent sets" />
            <List>
              {sets.slice(0, 10).map((s) => (
                <ListRow
                  key={s.id}
                  title={dayLabel(s.localDate, today)}
                  value={s.isWarmup ? `Warm-up · ${setText(s)}` : setText(s)}
                />
              ))}
            </List>
          </View>
        </>
      )}

      {exercise.userId !== null && !exercise.archived ? (
        <View style={styles.tight}>
          <Button title="Edit exercise" variant="ghost" onPress={() => router.push(href(`/gym/exercise/new?exerciseId=${exercise.id}`))} />
          <Button
            title="Archive exercise"
            variant="danger"
            onPress={() =>
              Alert.alert('Archive exercise?', 'It will disappear from the exercise list. Your history keeps it.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Archive',
                  style: 'destructive',
                  onPress: () => {
                    archive(exercise.id);
                    router.dismissTo(href('/gym'));
                  },
                },
              ])
            }
          />
        </View>
      ) : null}

      {demo !== null ? <RepDbCredit /> : null}
    </Screen>
  );
}

const useStyles = createStyles(({ colors }) => ({
  tight: { gap: theme.spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  tag: { paddingHorizontal: 10, paddingVertical: theme.spacing.xs, borderRadius: 999, backgroundColor: colors.fill },
  cards: { flexDirection: 'row', gap: theme.spacing.md },
  stacked: { flexDirection: 'column' },
  column: { flex: 1 },
}));
