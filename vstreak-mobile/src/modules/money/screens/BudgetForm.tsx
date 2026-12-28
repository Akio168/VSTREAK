import { useState } from 'react';
import { View } from 'react-native';
import { amountText, formatMoney, readAmount } from '@/core/money/amount';
import { useCurrency } from '@/core/money/useCurrency';
import { useProfile } from '@/core/profile/profile';
import { AmountInput } from '@/modules/money/components/AmountInput';
import { LoadState } from '@/modules/money/components/LoadState';
import { useLeaveForm } from '@/modules/money/components/useLeaveForm';
import { useBudgets } from '@/modules/money/hooks/useBudgets';
import { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

// The header covers the top, and the tab bar is hidden.
const EDGES = ['right', 'bottom', 'left'] as const;

export function BudgetForm() {
  const { data: budgets } = useBudgets();
  const { data: profile } = useProfile();
  const currency = useCurrency();
  const load = useMoneyLoad();
  // No empty field before the budget is known: saving it would replace the stored one.
  if (!budgets || !profile) {
    return (
      <Screen edges={EDGES}>
        <LoadState failed={load.failed} what="budget" retry={load.retry} />
      </Screen>
    );
  }
  const current = budgets.find((b) => b.currency === currency)?.monthlyMinor ?? null;
  return <Form key={currency} current={current} currency={currency} />;
}

function Form({ current, currency }: { current: number | null; currency: string }) {
  const styles = useStyles();
  const { setBudget } = useMoneyActions();
  // Filled in once: a later fetch must not overwrite what is being typed.
  const [initial] = useState(() => (current === null ? '' : amountText(current, currency)));
  const [text, setText] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const { left, leave } = useLeaveForm(text !== initial);
  const amount = readAmount(text, currency);

  const save = (monthlyMinor: number | null) => {
    if (left()) return;
    const result = setBudget(monthlyMinor);
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    leave();
  };

  return (
    <Screen
      keyboard
      liftFooter
      edges={EDGES}
      footer={
        <View style={styles.footer}>
          {problem ? (
            <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button
            title={amount ? `Save ${formatMoney(amount, currency)}` : 'Save'}
            disabled={!amount}
            onPress={() => amount && save(amount)}
          />
        </View>
      }
    >
      <AmountInput value={text} onChangeText={setText} currency={currency} autoFocus={current === null} />
      <Text variant="footnote" tone="muted" style={styles.center}>
        {`Applies to every month, for ${currency} entries.`}
      </Text>
      {current === null ? null : <Button title="Remove budget" variant="danger" onPress={() => save(null)} />}
    </Screen>
  );
}

const useStyles = createStyles(() => ({
  footer: { paddingHorizontal: theme.spacing.gutter, paddingVertical: theme.spacing.sm, gap: theme.spacing.xs },
  center: { textAlign: 'center' },
}));
