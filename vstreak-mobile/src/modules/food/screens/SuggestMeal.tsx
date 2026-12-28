import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { href } from '@/core/href';
import { useToday } from '@/core/useToday';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { useFoodSettings } from '@/modules/food/hooks/useFoodSettings';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import { useMeals } from '@/modules/food/hooks/useMeals';
import { mealName } from '@/modules/food/describe';
import { copyOf, suggestMeals, type ProteinLeft, type Suggestion } from '@/modules/food/suggest';
import type { Meal } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { LinkButton } from '@/ui/LinkButton';
import { List, ListRow } from '@/ui/List';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// Fewer different meals than this make for a thin choice.
const ENOUGH = 3;
// Logging and Undo swap the buttons, so the second tap of a double tap would land on a different one.
const TAP_GAP_MS = 500;

const proteinText = ({ grams, atMost }: ProteinLeft) =>
  grams === null ? null : `${atMost ? 'at most ' : ''}${grouped(grams)} g protein`;

function describe({ kcal, protein, partial, kcalAfter, proteinAfter }: Suggestion) {
  const has = protein === null ? 'protein not known' : `${partial ? 'at least ' : ''}${grouped(protein)} g protein`;
  const leaves = [`${grouped(kcalAfter)} kcal`, proteinAfter && proteinText(proteinAfter)].filter(Boolean).join(', ');
  return `${grouped(kcal)} kcal · ${has}\nLeaves ${leaves}`;
}

/** Past meals that fit in what is left today, each logged again with one tap. */
export function SuggestMeal() {
  const styles = useStyles();
  const router = useRouter();
  const { today } = useToday();
  const { data: meals } = useMeals();
  const { data: settings } = useFoodSettings();
  const load = useFoodLoad();
  const { addMeal, deleteMeal } = useMealActions();
  const [logged, setLogged] = useState<Meal | null>(null);
  // One lock for the whole screen: logging reorders the list, so a second tap could land on another meal.
  const lock = useRef(false);
  const lastTap = useRef(0);
  const once = (action: () => void) => () => {
    const now = Date.now();
    if (now - lastTap.current < TAP_GAP_MS) return;
    lastTap.current = now;
    action();
  };
  const logMeal = () => router.push(href('/food/add'));

  const log = async (source: Meal) => {
    if (lock.current) return;
    lock.current = true;
    const result = await addMeal(copyOf(source));
    if (result.ok) {
      setLogged(result.meal);
      return;
    }
    lock.current = false;
    Alert.alert(result.message);
  };

  const undo = (meal: Meal) => {
    deleteMeal(meal);
    setLogged(null);
    lock.current = false;
  };

  if (today === null || meals === undefined || !settings) {
    return (
      <Screen>
        {load.failed ? (
          <Card>
            <Text tone="muted">Couldn’t load your food. Check your connection.</Text>
            <Button title="Retry" variant="ghost" onPress={load.retry} />
          </Card>
        ) : (
          <Text tone="muted">Loading your meals…</Text>
        )}
      </Screen>
    );
  }

  const { kcalTarget, proteinTargetG } = settings;
  if (kcalTarget === null) {
    return (
      <Screen>
        <Card>
          <Text variant="headline">Set a daily calorie target first</Text>
          <Text tone="muted">It is what the suggestions count down from.</Text>
          <Button title="Set targets" onPress={() => router.push(href('/food/targets'))} />
        </Card>
      </Screen>
    );
  }

  const { left, known, suggestions } = suggestMeals(meals, today, { kcalTarget, proteinTargetG });
  const protein = left.protein && proteinText(left.protein);
  const nothing =
    known === 0
      ? 'No meals to choose from yet'
      : left.kcal === 0
        ? 'You’ve reached today’s calories'
        : `Nothing you’ve logged fits in ${grouped(left.kcal)} kcal`;

  return (
    <Screen>
      <Card>
        <View accessible style={styles.centre}>
          <Text variant="display" style={styles.numeric} maxFontSizeMultiplier={1.9}>
            {grouped(left.over > 0 ? left.over : left.kcal)}
          </Text>
          <Text variant="footnote" tone="muted">
            {left.over > 0 ? 'kcal over today' : 'kcal left today'}
          </Text>
          {protein ? <Text style={styles.protein}>{`${protein} to go`}</Text> : null}
        </View>
      </Card>

      {logged ? (
        <Card>
          <Text variant="headline" accessibilityLiveRegion="polite">{`Logged ${mealName(logged.items)}`}</Text>
          <Button title="Done" onPress={once(() => router.back())} />
          <LinkButton centered title="Undo" onPress={once(() => undo(logged))} />
        </Card>
      ) : suggestions.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Meals that fit" />
          <List>
            {suggestions.map((s) => (
              <ListRow
                key={s.meal.id}
                title={s.name}
                strong
                subtitle={describe(s)}
                accessory={
                  <LinkButton end title="Log" accessibilityLabel={`Log ${s.name}`} onPress={once(() => void log(s.meal))} />
                }
              />
            ))}
          </List>
          {known < ENOUGH ? (
            <>
              <Text variant="footnote" tone="muted">
                Only a few meals to choose from so far.
              </Text>
              <LinkButton title="Log a meal" onPress={logMeal} />
            </>
          ) : null}
        </View>
      ) : (
        <Card>
          <Text variant="headline">{nothing}</Text>
          {known === 0 ? <Text tone="muted">Meals you log are offered here when they fit your day.</Text> : null}
          <Button title="Log a meal" onPress={logMeal} />
        </Card>
      )}
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  centre: { alignItems: 'center' },
  numeric: { fontVariant: ['tabular-nums'] },
  protein: { marginTop: theme.spacing.sm, textAlign: 'center' },
  section: { gap: theme.spacing.sm },
}));
