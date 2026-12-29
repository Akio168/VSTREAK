import type { MealExpenseSource, MealExpenseValue } from '@/core/money/mealExpense';
import { useCurrency } from '@/core/money/useCurrency';
import { useProfile } from '@/core/profile/profile';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';

const IS_INCOME = { ok: false, message: 'This meal’s entry is an income in Money. Change it there first.' } as const;
const NOT_LOADED = { ok: false, message: 'The price is still loading. Try again in a moment.' } as const;

/** The price of a meal: the expense that has the meal's id as its own. */
export const MoneyMealExpense: MealExpenseSource = ({ mealId, children }) => {
  const { data: profile } = useProfile();
  const { data: entries } = useEntries();
  const load = useMoneyLoad();
  const setting = useCurrency();
  const { addEntry, editEntry, deleteEntry } = useMoneyActions();
  const found = entries?.find((e) => e.id === mealId && e.kind === 'expense');

  // A new expense needs the profile for its currency. Only a saved meal can already have one.
  const known = !!profile && (mealId === null || !!entries);
  const price = found ? { amountMinor: found.amountMinor, currency: found.currency } : known ? null : undefined;

  const save: MealExpenseValue['save'] = (meal, amountMinor) => {
    const existing = entries?.find((e) => e.id === meal.id && e.kind === 'expense');
    // Without the list it cannot be told whether a saved meal has an expense already.
    if (mealId !== null && !entries) return NOT_LOADED;
    // Adding would overwrite it: an entry shares the meal's id.
    if (!existing && amountMinor !== null && entries?.some((e) => e.id === meal.id)) return IS_INCOME;
    if (existing) return amountMinor === null ? deleteEntry(existing) : editEntry(existing, { amountMinor });
    if (amountMinor === null) return { ok: true };
    const { id, title, localDate } = meal;
    return addEntry({ id, kind: 'expense', amountMinor, category: 'food', title, localDate }, 'meal');
  };

  return (
    <>{children({ price, failed: price === undefined && load.failed, currency: found?.currency ?? setting, save })}</>
  );
};
