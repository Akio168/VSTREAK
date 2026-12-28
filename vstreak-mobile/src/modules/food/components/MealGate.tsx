import type { ReactNode } from 'react';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useMeals } from '@/modules/food/hooks/useMeals';
import type { Meal } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Shows a meal once it is there, and says so while it loads or when it is not. */
export function MealGate({ id, children }: { id: string | undefined; children: (meal: Meal) => ReactNode }) {
  const { data } = useMeals();
  const load = useFoodLoad();
  const meal = data?.find((m) => m.id === id);
  if (meal) return <>{children(meal)}</>;
  return (
    <Screen>
      {data ? (
        <Text tone="muted">Meal not found.</Text>
      ) : load.failed ? (
        <Card>
          <Text tone="muted">Couldn’t load your food. Check your connection.</Text>
          <Button title="Retry" variant="ghost" onPress={load.retry} />
        </Card>
      ) : (
        <Text tone="muted">Loading…</Text>
      )}
    </Screen>
  );
}
