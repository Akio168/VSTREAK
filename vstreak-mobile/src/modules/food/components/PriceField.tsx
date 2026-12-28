import { useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { amountText, readAmount } from '@/core/money/amount';
import { typedAmountProblem } from '@/core/money/amountProblem';
import { currencyOf } from '@/core/money/currencies';
import type { MealExpenseValue } from '@/core/money/mealExpense';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';

/** What saving is to do with the price: `change` is undefined to leave it, null to remove it. */
export type ReadPrice = { ok: true; change?: number | null } | { ok: false };

/** The state of a meal's price field. It belongs to the screen, so it outlasts the field being shown. */
export function usePriceField(expense: MealExpenseValue | undefined) {
  const price = expense?.price;
  const currency = expense?.currency ?? '';
  // The saved price as it was first known. A later fetch must not overwrite what is being typed.
  const [saved, setSaved] = useState<{ text: string; minor: number | null }>();
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!saved && price !== undefined) {
    setSaved({ text: price ? amountText(price.amountMinor, price.currency) : '', minor: price?.amountMinor ?? null });
  }
  const unsaved = !!saved && typed !== null && typed !== saved.text;

  return {
    currency,
    text: typed ?? saved?.text ?? '',
    known: !!saved,
    failed: !saved && !!expense?.failed,
    /** What stopped the last save. */
    problem,
    unsaved,
    change(text: string) {
      setTyped(text);
      setProblem(null);
    },
    read(): ReadPrice {
      if (!unsaved) return { ok: true };
      const amount = readAmount(typed, currency);
      if (amount === undefined) {
        // Nothing is said about "0" while it is typed, as it may still become an amount.
        const message = typedAmountProblem(typed, currency) ?? 'Enter an amount above zero.';
        setProblem(message);
        AccessibilityInfo.announceForAccessibility(message);
        return { ok: false };
      }
      return amount === saved.minor ? { ok: true } : { ok: true, change: amount };
    },
  };
}

export type PriceFieldState = ReturnType<typeof usePriceField>;

/** The price of the meal on its form. Locked, not empty, while the saved price is not known. */
export function PriceField({ field, disabled }: { field: PriceFieldState; disabled?: boolean }) {
  const styles = useStyles();
  const { known, failed, currency, text } = field;
  const { symbol, name, digits } = currencyOf(currency);
  const refused = known ? (typedAmountProblem(text, currency) ?? field.problem) : null;
  return (
    <View style={styles.wrap}>
      <TextField
        label="Price (optional)"
        accessibilityLabel={`Price (optional), in ${name}`}
        prefix={known ? symbol : undefined}
        value={known ? text : failed ? 'Not loaded' : 'Loading…'}
        onChangeText={field.change}
        keyboardType={digits === 0 ? 'number-pad' : 'decimal-pad'}
        maxLength={18}
        editable={known && !disabled}
        error={failed ? 'Couldn’t load the price.' : refused}
        outlineError={known}
      />
      {refused ? null : (
        <Text variant="footnote" tone="muted">
          {known
            ? 'Saved as a Food expense in Money.'
            : failed
              ? 'Saving the meal leaves the price as it is.'
              : 'The rest of the meal can still be changed.'}
        </Text>
      )}
    </View>
  );
}

/** Next to the save button, because the field may be out of sight. */
export function PriceProblem({ field }: { field: PriceFieldState }) {
  return field.problem ? (
    <Text variant="footnote" tone="danger">{`Check the price: ${field.problem}`}</Text>
  ) : null;
}

const useStyles = createStyles(() => ({
  wrap: { gap: theme.spacing.xs },
}));
