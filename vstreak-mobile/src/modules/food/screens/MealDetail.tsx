import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { dayLabel, resolveTimeZone } from '@/core/dates';
import { href } from '@/core/href';
import { useProfile } from '@/core/profile/profile';
import { useToday } from '@/core/useToday';
import { FoodRow } from '@/modules/food/components/ItemFields';
import { MealGate } from '@/modules/food/components/MealGate';
import { SavedPhotos } from '@/modules/food/components/PhotoStrip';
import { TotalCard } from '@/modules/food/components/TotalCard';
import { mealTime } from '@/modules/food/describe';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import type { Meal } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { List } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

export function MealDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Deleting takes the meal out of the list at once, while this screen is still closing.
  const [deleted, setDeleted] = useState(false);
  if (deleted) return null;
  return <MealGate id={id}>{(meal) => <Detail meal={meal} onDeleted={() => setDeleted(true)} />}</MealGate>;
}

function Detail({ meal, onDeleted }: { meal: Meal; onDeleted: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const { data: profile } = useProfile();
  const { today } = useToday();
  const { deleteMeal } = useMealActions();
  const done = useRef(false);
  const time = mealTime(meal.eatenAt, resolveTimeZone(profile?.timezone));

  const remove = () => {
    if (done.current) return;
    done.current = true;
    onDeleted();
    deleteMeal(meal);
    router.back();
  };

  const confirm = () =>
    Alert.alert('Delete this meal?', meal.photos.length > 0 ? 'The meal and its photos are deleted.' : 'The meal is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);

  return (
    <Screen>
      <Text tone="muted">{today === null ? time : `${dayLabel(meal.localDate, today)}, ${time}`}</Text>
      <SavedPhotos photos={meal.photos} />
      {meal.note ? (
        <Text variant="footnote" tone="muted">{`Note: ${meal.note}`}</Text>
      ) : null}
      <TotalCard title="Meal total" items={meal.items} />
      <View style={styles.section}>
        <SectionHeader title="Foods" />
        <List>
          {meal.items.map((item) => (
            <FoodRow key={item.id} item={item} />
          ))}
        </List>
      </View>
      <View style={styles.section}>
        <Button title="Edit" variant="ghost" onPress={() => router.push(href(`/food/edit/${meal.id}`))} />
        <Button title="Delete" variant="danger" onPress={confirm} />
      </View>
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  section: { gap: theme.spacing.sm },
}));
