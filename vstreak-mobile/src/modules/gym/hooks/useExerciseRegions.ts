import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';
import { gymKeys } from '@/modules/gym/keys';
import type { Region } from '@/modules/gym/regions';

export type ExerciseRegion = { region: Region; weight: number };

/** The non-deleted muscle regions of one exercise, with their weights. */
export function useExerciseRegions(exerciseId: string | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: gymKeys.regions(userId, exerciseId),
    enabled: !!userId && !!exerciseId,
    queryFn: async (): Promise<ExerciseRegion[]> => {
      const { data, error } = await supabase
        .from('exercise_regions')
        .select('region,weight')
        .eq('exercise_id', exerciseId!)
        .is('deleted_at', null);
      if (error) throw new Error(error.message);
      return (data ?? []).map((r: { region: Region; weight: number | string }) => ({
        region: r.region,
        weight: Number(r.weight),
      }));
    },
  });
}
