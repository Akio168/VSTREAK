import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { resolveTimeZone } from '@/core/dates';
import { href } from '@/core/href';
import { useProfile } from '@/core/profile/profile';
import { MealRow } from '@/modules/food/components/MealRow';
import { TotalCard } from '@/modules/food/components/TotalCard';
import { useFoodDay } from '@/modules/food/hooks/useFoodDay';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import type { FoodSettings } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

function targetsValue({ kcalTarget, proteinTargetG }: FoodSettings): string {
  const parts = [
    kcalTarget === null ? null : `${grouped(kcalTarget)} kcal`,
    proteinTargetG === null ? null : `${grouped(proteinTargetG)} g${kcalTarget === null ? ' protein' : ''}`,
  ];
  return parts.filter(Boolean).join(' · ') || 'Not set';
}

export function FoodHome() {
  const styles = useStyles();
  const router = useRouter();
  const large = useLargeText();
  const day = useFoodDay();
  const { data: settings } = useFoodSettings();
  const { data: profile } = useProfile();
  const load = useFoodLoad();
  const timeZone = resolveTimeZone(profile?.timezone);
  const open = (path: string) => router.push(href(path));

  const count = day?.meals.length;
  const summary =
    count === undefined
      ? load.failed
        ? 'Not loaded'
        : 'Loading…'
      : count === 0
        ? 'No meals yet today.'
        : `${count} ${count === 1 ? 'meal' : 'meals'} today`;
  const targets = settings ? targetsValue(settings) : undefined;

  return (
    <Screen>
      <View>
        <Text variant="largeTitle" accessibilityRole="header">
          Food
        </Text>
        <Text tone="muted">{summary}</Text>
      </View>

      {day && day.meals.length > 0 ? <TotalCard title="Today" items={day.meals.flatMap((meal) => meal.items)} /> : null}
      <Button title="Add meal" onPress={() => open('/food/add')} />

      {!day ? (
        <Card>
          {load.failed ? (
            <>
              <Text tone="muted">Couldn’t load your food. Check your connection.</Text>
              <Button title="Retry" variant="ghost" onPress={load.retry} />
            </>
          ) : (
            <Text tone="muted">Loading…</Text>
          )}
        </Card>
      ) : day.meals.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Meals today" />
          <List>
            {day.meals.map((meal) => (
              <MealRow key={meal.id} meal={meal} timeZone={timeZone} onPress={() => open(`/food/meal/${meal.id}`)} />
            ))}
          </List>
        </View>
      ) : null}

      <List>
        <ListRow
          title="Targets"
          // At large text the value has no room beside the title.
          subtitle={large ? targets : undefined}
          value={large ? undefined : targets}
          onPress={() => open('/food/targets')}
        />
      </List>
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
}));
