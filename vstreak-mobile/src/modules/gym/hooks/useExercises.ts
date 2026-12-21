import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { fetchAll } from '@/core/supabase/fetchAll';
import { supabase } from '@/core/supabase/client';
import { gymKeys } from '@/modules/gym/keys';
import { rowToExercise, type ExerciseRow } from '@/modules/gym/mappers';
import type { Exercise } from '@/modules/gym/types';

export function useExercises() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: gymKeys.exercises(userId),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Exercise[]> => {
      const rows = await fetchAll<ExerciseRow>((from, to) =>
        supabase
          .from('exercises')
          .select('id,user_id,slug,name,equipment,kind')
          .is('deleted_at', null)
          .order('name')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToExercise);
    },
  });
}
