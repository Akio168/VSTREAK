import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';
import { xpKeys } from '@/core/xp/events';

/** The query behind `useXpTotal`, for a module's load state. */
export function useXpTotalQuery() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: xpKeys.total(userId),
    enabled: !!userId,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.from('xp_totals').select('total').eq('user_id', userId!).maybeSingle();
      if (error) throw new Error(error.message);
      // No row: no event yet.
      return (data as { total: number } | null)?.total ?? 0;
    },
  });
}

/** The XP that counts now. `xp` is undefined until it has loaded. */
export function useXpTotal(): { xp: number | undefined; isError: boolean } {
  const { data, isError } = useXpTotalQuery();
  return { xp: data, isError };
}
