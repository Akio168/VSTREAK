import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { dayLabel } from '@/core/dates';
import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useToday } from '@/modules/gym/hooks/useToday';
import { useTodayCalories, useWeekNumbers, useWeekSummary } from '@/modules/gym/hooks/useWeekSummary';
import { useWorkoutControls } from '@/modules/gym/hooks/useWorkoutControls';
import { href } from '@/modules/gym/href';
import { duration, groupNames, setCount, trained } from '@/modules/gym/widgets/dayText';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { grouped } from '@/ui/format';
import { icons } from '@/ui/Icon';
import { List, ListRow } from '@/ui/List';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

const lastTrained = (localDate: string, today: string) => {
  const day = dayLabel(localDate, today);
  return `Last trained: ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day}`;
};

/** What was trained today, and how to start a workout or follow the one in progress. */
export function TrainingWidget() {
  const styles = useStyles();
  const router = useRouter();
  const week = useWeekSummary();
  const numbers = useWeekNumbers();
  const burned = useTodayCalories();
  const { data: history } = useGymHistory();
  const { today } = useToday();
  const { active, start, logSet, finish } = useWorkoutControls({ fromOtherTab: true });
  // Over the gym's first screen, so Back leads there.
  const open = (path: string) => router.push(href(path), { withAnchor: true });

  const day = week?.days.find((d) => d.isToday);
  const weekSets = week?.days.reduce((sum, d) => sum + d.workingSets, 0);
  const kcal = burned && burned.missing !== 'all' ? Math.round(burned.kcal ?? 0) : 0;
  const latest = history?.reduce<string | undefined>((max, s) => (max && max >= s.localDate ? max : s.localDate), undefined);
  const noBodyweight = numbers?.missing === 'all';

  return (
    <View style={styles.section}>
      <SectionHeader title="Training" note={weekSets === undefined ? undefined : `${setCount(weekSets)} this week`} />
      {!week || active === undefined ? <LoadingCard /> : null}
      {active ? <ActiveWorkoutCard quiet session={active} onLogSet={logSet} onFinish={finish} /> : null}
      {(day && trained(day)) || active === null || noBodyweight ? (
        <List>
          {day && trained(day) ? (
            <ListRow
              icon={icons.gym}
              title={groupNames(day) || 'Workout'}
              subtitle={['Today', setCount(day.workingSets), duration(day.durationMs), kcal > 0 ? `${grouped(kcal)} kcal` : null]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => open('/gym/history')}
            />
          ) : null}
          {active === null ? (
            <ListRow
              icon={icons.plus}
              title="Start workout"
              subtitle={latest && today ? lastTrained(latest, today) : undefined}
              onPress={start}
            />
          ) : null}
          {noBodyweight ? (
            <ListRow title="Add your bodyweight" subtitle="To count calories burned" onPress={() => router.push(href('/body-stats'))} />
          ) : null}
        </List>
      ) : null}
      {numbers?.missing === 'some' ? (
        <Text variant="footnote" tone="muted">
          Some workouts are not counted in calories
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
}));
