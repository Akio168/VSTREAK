import { useQueryClient } from '@tanstack/react-query';
import type { ModuleAssistant } from '@/core/assistant/types';
import { useAuth } from '@/core/auth/AuthProvider';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { useCurrency } from '@/core/money/useCurrency';
import { newId } from '@/core/offline/ids';
import { useProfile } from '@/core/profile/profile';
import { firstLoadedDay, type ActionContext } from '@/modules/money/api';
import { useBudgets } from '@/modules/money/hooks/useBudgets';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { useMoneyLoad } from '@/modules/money/hooks/useMoneyLoad';
import { moneyKeys } from '@/modules/money/keys';
import { moneyTools } from '@/modules/money/tools';
import type { Budget, Entry } from '@/modules/money/types';
import { icons } from '@/ui/Icon';

const MoneyTools: ModuleAssistant['Tools'] = ({ children }) => {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  const { data: profile } = useProfile();
  const currency = useCurrency();
  const entries = useEntries();
  const budgets = useBudgets();
  const { failed, retry } = useMoneyLoad();
  const actions = useMoneyActions();

  const context = (): ActionContext => ({
    userId: userId ?? '',
    now: new Date(),
    timeZone: resolveTimeZone(profile?.timezone),
    currency,
    source: 'assistant',
    newId,
  });
  const tools = moneyTools({
    // From the cache, not from this render, so that a second call sees the first.
    entries: () => {
      const { now, timeZone } = context();
      const first = firstLoadedDay(localDateString(now, timeZone));
      return queryClient.getQueryData<Entry[]>(moneyKeys.entries(userId))?.filter((e) => e.localDate >= first);
    },
    budgets: () => queryClient.getQueryData<Budget[]>(moneyKeys.budgets(userId)),
    context,
    actions,
  });

  return <>{children({ ready: !!profile && !!entries.data && !!budgets.data, failed, retry, tools })}</>;
};

export const moneyAssistant: ModuleAssistant = {
  suggestions: ['How much can I still spend this month?', 'Add 5.50 for lunch'],
  start: { label: 'Add an entry', icon: icons.money, route: '/money/add' },
  Tools: MoneyTools,
};
