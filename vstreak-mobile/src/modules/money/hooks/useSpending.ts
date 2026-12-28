import { useCurrency } from '@/core/money/useCurrency';
import { useProfile } from '@/core/profile/profile';
import { useToday, type ClockOptions } from '@/core/useToday';
import { getSpendingSummary } from '@/modules/money/api';
import { useBudgets } from '@/modules/money/hooks/useBudgets';
import { useEntries } from '@/modules/money/hooks/useEntries';
import type { Period } from '@/modules/money/types';

/** `data` stays undefined until everything it is calculated from has loaded, so that zeros are never shown for it. */
export function useSpending(period: Period, options?: ClockOptions) {
  const profile = useProfile();
  const currency = useCurrency();
  const { today } = useToday(options);
  const entries = useEntries(options);
  const budgets = useBudgets();
  return {
    data:
      today === null || !entries.data || !budgets.data
        ? undefined
        : getSpendingSummary(entries.data, budgets.data, { period, currency, today }),
    isError: profile.isError || entries.isError || budgets.isError,
    refetch: () => {
      void profile.refetch();
      void entries.refetch();
      void budgets.refetch();
    },
  };
}
