import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { MealExpenseValueOf, type MealExpenseValue } from '@/core/money/mealExpense';
import { MealGate } from '@/modules/food/components/MealGate';
import { FormProblem, MealForm, useMealForm } from '@/modules/food/components/MealForm';
import { SavedPhotos } from '@/modules/food/components/PhotoStrip';
import { PriceField, PriceProblem, usePriceField } from '@/modules/food/components/PriceField';
import { mealName } from '@/modules/food/describe';
import { draftOf, MAX_NOTE, type ItemDraft } from '@/modules/food/draft';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import type { Meal } from '@/modules/food/types';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';

const typed = (drafts: readonly ItemDraft[]) =>
  JSON.stringify(drafts.map((d) => [d.id, d.name, d.portion, d.kcal, d.proteinG, d.carbsG, d.fatG]));

export function EditMeal() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <MealGate id={id}>
      {(meal) => (
        <MealExpenseValueOf key={meal.id} mealId={meal.id}>
          {(expense) => <EditForm meal={meal} expense={expense} />}
        </MealExpenseValueOf>
      )}
    </MealGate>
  );
}

/** The note, the foods and the price of a saved meal. Its photos cannot be changed and there is no new estimate. */
function EditForm({ meal, expense }: { meal: Meal; expense: MealExpenseValue | undefined }) {
  const styles = useStyles();
  const router = useRouter();
  const { editMeal } = useMealActions();
  // As it was when editing began: a later fetch must not overwrite what is being typed.
  const [before] = useState(meal);
  const form = useMealForm(() => before.items.map(draftOf));
  const [note, setNote] = useState(before.note);
  const price = usePriceField(expense);
  const [refused, setRefused] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<'saved' | 'discarded' | null>(null);
  const saved = useRef(false);

  const unsaved = note !== before.note || typed(form.drafts) !== typed(before.items.map(draftOf)) || price.unsaved;
  const allowLeaving = usePreventRemove(unsaved && leaving === null, ({ repeat }) => {
    Alert.alert('Discard your changes?', 'They have not been saved.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving('discarded');
          repeat();
        },
      },
    ]);
  });

  useEffect(() => {
    if (leaving !== 'saved') return;
    allowLeaving();
    router.back();
  }, [leaving, allowLeaving, router]);

  const submit = () => {
    if (saved.current) return;
    setRefused(null);
    const items = form.read();
    // Both are read, so that both say what is wrong.
    const priced = price.read();
    if (!items || !priced.ok) return;
    // The price goes first: if it is refused, the meal is not written and the form stays.
    if (expense && priced.change !== undefined) {
      const { id, localDate } = before;
      const kept = expense.save({ id, localDate, title: mealName(items) }, priced.change);
      if (!kept.ok) {
        setRefused(kept.message);
        return;
      }
    }
    saved.current = true;
    editMeal(before, { note, items });
    setLeaving('saved');
  };

  return (
    <Screen keyboard>
      <SavedPhotos photos={before.photos} />
      <TextField
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="For example: cooked in two spoons of oil"
        multiline
        maxLength={MAX_NOTE}
        autoCapitalize="sentences"
        autoCorrect
      />
      <MealForm form={form} />
      {expense ? <PriceField field={price} /> : null}
      <View style={styles.actions}>
        <FormProblem form={form} />
        <PriceProblem field={price} />
        {refused ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {refused}
          </Text>
        ) : null}
        <Button title="Save" onPress={submit} />
      </View>
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  actions: { gap: theme.spacing.sm },
}));
