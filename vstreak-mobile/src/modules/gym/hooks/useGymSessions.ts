import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { fetchAll } from '@/core/supabase/fetchAll';
import { supabase } from '@/core/supabase/client';
import { gymKeys } from '@/modules/gym/keys';
import { rowToSession, type SessionRow } from '@/modules/gym/mappers';
import type { GymSession } from '@/modules/gym/types';

export function useGymSessions() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: gymKeys.sessions(userId),
    enabled: !!userId,
    queryFn: async (): Promise<GymSession[]> => {
      const rows = await fetchAll<SessionRow>((from, to) =>
        supabase
          .from('workout_sessions')
          .select('id,local_date,started_at,ended_at,mode,calories_kcal,calories_source')
          .is('deleted_at', null)
          .order('started_at')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToSession);
    },
  });
}
