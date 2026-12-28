import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { ExerciseRow } from '@/modules/gym/components/ExerciseRow';
import { RepDbCredit } from '@/modules/gym/components/RepDbCredit';
import { WeekCard } from '@/modules/gym/components/WeekCard';
import { describePr, lastSessionLine } from '@/modules/gym/describe';
import { recentExerciseIds } from '@/modules/gym/exercises';
import { useExerciseList } from '@/modules/gym/hooks/useExerciseList';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import { useWorkoutControls } from '@/modules/gym/hooks/useWorkoutControls';
import { href } from '@/modules/gym/href';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ChipRow } from '@/ui/ChipRow';
import { icons } from '@/ui/Icon';
import { LinkButton } from '@/ui/LinkButton';
import { DisclosureRow, List, ListRow } from '@/ui/List';
import { ListScreen } from '@/ui/ListScreen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SearchField } from '@/ui/SearchField';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

export function GymHome() {
  const styles = useStyles();
  const router = useRouter();
  const large = useLargeText();
  const { data: history } = useGymHistory();
  const { data: exercises } = useExercises();
  const { data: profile } = useProfile();
  const { prs, ready } = useWeeklyPrs();
  const list = useExerciseList();
  const unit = profile?.weight_unit ?? 'kg';
  const timeZone = resolveTimeZone(profile?.timezone);

  const today = localDateString(new Date(), timeZone);
  const nameOf = (id: string) => exercises?.find((e) => e.id === id)?.name ?? 'Exercise';
  const recent = useMemo(() => {
    // Waits for the exercises, so no row appears without its name or for an archived one.
    if (exercises === undefined) return [];
    const archivedIds = new Set(exercises.filter((e) => e.archived).map((e) => e.id));
    return recentExerciseIds(history ?? [], 5, archivedIds);
  }, [history, exercises]);

  const { active, start, logSet, finish } = useWorkoutControls();
  const open = (path: string) => router.push(href(path));

  // A workout in progress has its own buttons. At large text these scroll with the page, not pinned over it.
  const actions = active ? undefined : (
    <View style={styles.tight}>
      {active === null ? <Button title="Start workout" icon={icons.plus} onPress={start} /> : null}
      <LinkButton centered title="Log a set" onPress={logSet} />
    </View>
  );

  const header = (
    <View style={styles.header}>
      <ScreenHeader eyebrow="This week" title="Gym" onProfile={() => router.push(href('/settings'))} />
      <WeekCard />

      {active ? <ActiveWorkoutCard session={active} onLogSet={logSet} onFinish={finish} /> : large ? actions : null}

      <View style={styles.tight}>
        <SectionHeader title="Recent" action={{ label: 'History', onPress: () => open('/gym/history') }} />
        {recent.length > 0 ? (
          <View testID="recent">
            <List>
              {recent.map((id) => (
                <ListRow
                  key={id}
                  icon={icons.gym}
                  title={nameOf(id)}
                  subtitle={lastSessionLine(history ?? [], id, today, unit)}
                  onPress={() => open(`/gym/log?exerciseId=${id}`)}
                  accessory={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Details for ${nameOf(id)}`}
                      onPress={() => open(`/gym/exercise/${id}`)}
                      style={({ pressed }) => [styles.details, pressed && styles.pressed]}
                    >
                      <Text variant="headline" tone="accent">
                        Details
                      </Text>
                    </Pressable>
                  }
                />
              ))}
            </List>
          </View>
        ) : (
          <Card>
            <Text tone="muted">
              {history === undefined || exercises === undefined ? 'Loading…' : 'Exercises you log will show here.'}
            </Text>
          </Card>
        )}
      </View>

      <List>
        <ListRow title="Progress" onPress={() => open('/gym/progress')} />
        <ListRow title="Body stats" onPress={() => open('/body-stats')} />
      </List>

      <List>
        <DisclosureRow
          title="PRs this week"
          subtitle={!ready ? 'Loading…' : prs.length === 0 ? 'No PRs yet this week.' : undefined}
          value={ready && prs.length > 0 ? String(prs.length) : undefined}
        >
          {ready
            ? prs.map((pr, i) => (
                <Text key={`${pr.setId}-${pr.kind}-${i}`} variant="label">{`${nameOf(pr.exerciseId)}: ${describePr(pr, unit)}`}</Text>
              ))
            : null}
        </DisclosureRow>
      </List>

      <SectionHeader
        title="Exercises"
        action={{ label: 'Add', accessibilityLabel: 'Add custom exercise', onPress: () => open('/gym/exercise/new') }}
      />
    </View>
  );

  return (
    <ListScreen
      data={list.visible}
      keyExtractor={(e) => e.id}
      renderItem={(e, index) => (
        <ExerciseRow
          exercise={e}
          regions={list.regions}
          position={{ first: index === 0, last: index === list.visible.length - 1 }}
          onPress={() => open(`/gym/exercise/${e.id}`)}
        />
      )}
      header={header}
      search={(onFocus) => (
        <View style={styles.tight}>
          <SearchField value={list.query} onChangeText={list.setQuery} onFocus={onFocus} placeholder="Search exercises" />
          <ChipRow label="Equipment" options={list.filters} value={list.filter} onChange={list.setFilter} />
        </View>
      )}
      footer={<RepDbCredit />}
      pinned={large ? undefined : actions}
      empty={
        <Text tone="muted" style={styles.empty}>
          {list.loading ? 'Loading exercises…' : 'No exercises match your search.'}
        </Text>
      }
    />
  );
}

const useStyles = createStyles(() => ({
  header: { gap: theme.spacing.lg },
  tight: { gap: theme.spacing.sm },
  details: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  empty: { textAlign: 'center', paddingVertical: theme.spacing.lg },
}));
