import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { fetchAll } from '@/core/supabase/fetchAll';
import { supabase } from '@/core/supabase/client';
import { gymKeys } from '@/modules/gym/keys';
import { toRegionMap, type RegionMap, type RegionMapRow } from '@/modules/gym/regionMap';

/** The non-deleted muscle regions of every exercise the user can see. */
export function useRegionMap() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: gymKeys.regionMap(userId),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<RegionMap> => {
      const rows = await fetchAll<RegionMapRow>((from, to) =>
        supabase
          .from('exercise_regions')
          .select('exercise_id,region,weight')
          .is('deleted_at', null)
          .order('exercise_id')
          .order('region')
          .range(from, to),
      );
      return toRegionMap(rows);
    },
  });
}
