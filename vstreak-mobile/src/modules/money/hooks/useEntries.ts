import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';
import { fetchAll } from '@/core/supabase/fetchAll';
import { useToday, type ClockOptions } from '@/core/useToday';
import { firstLoadedDay } from '@/modules/money/api';
import { moneyKeys } from '@/modules/money/keys';
import { ENTRY_COLUMNS, rowToEntry, type EntryRow } from '@/modules/money/mappers';
import type { Entry } from '@/modules/money/types';

/** The entries of this month and the 11 before it. `listEntries` puts them in order for a screen. */
export function useEntries(options?: ClockOptions) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { today } = useToday(options);
  const start = today === null ? null : firstLoadedDay(today);
  return useQuery({
    queryKey: moneyKeys.entries(userId),
    enabled: !!userId && start !== null,
    queryFn: async (): Promise<Entry[]> => {
      const rows = await fetchAll<EntryRow>((from, to) =>
        supabase
          .from('money_entries')
          .select(ENTRY_COLUMNS)
          .is('deleted_at', null)
          .gte('local_date', start!)
          .order('local_date')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToEntry);
    },
    // A cached list can be older than the range, for example after the month has changed.
    select: (entries) => (start === null ? entries : entries.filter((e) => e.localDate >= start)),
  });
}
