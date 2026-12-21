import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { fetchAll } from '@/core/supabase/fetchAll';
import { supabase } from '@/core/supabase/client';
import { gymKeys } from '@/modules/gym/keys';
import { rowToSet, type SetRow } from '@/modules/gym/mappers';
import type { GymSet } from '@/modules/gym/types';

/** The user's whole set history, oldest first. It stays in the cache so PRs work offline. */
export function useGymHistory() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: gymKeys.history(userId),
    enabled: !!userId,
    queryFn: async (): Promise<GymSet[]> => {
      const rows = await fetchAll<SetRow>((from, to) =>
        supabase
          .from('gym_sets')
          .select('id,session_id,exercise_id,weight_kg,reps,is_warmup,performed_at,local_date,created_at')
          .is('deleted_at', null)
          .order('performed_at')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToSet);
    },
  });
}
