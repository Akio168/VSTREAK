import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';
import { moneyKeys } from '@/modules/money/keys';
import { BUDGET_COLUMNS, rowToBudget, type BudgetRow } from '@/modules/money/mappers';
import type { Budget } from '@/modules/money/types';

/** At most one per currency. */
export function useBudgets() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: moneyKeys.budgets(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Budget[]> => {
      const { data, error } = await supabase.from('money_budgets').select(BUDGET_COLUMNS).eq('user_id', userId!);
      if (error) throw new Error(error.message);
      return (data as BudgetRow[]).map(rowToBudget);
    },
  });
}
