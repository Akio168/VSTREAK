import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { bodyKeys } from '@/core/body/keys';
import { rowToMeasurement, type MeasurementRow } from '@/core/body/mappers';
import type { BodyMeasurement } from '@/core/body/types';
import { supabase } from '@/core/supabase/client';
import { fetchAll } from '@/core/supabase/fetchAll';

/** The user's bodyweight entries, oldest first. */
export function useBodyMeasurements() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: bodyKeys.measurements(userId),
    enabled: !!userId,
    queryFn: async (): Promise<BodyMeasurement[]> => {
      const rows = await fetchAll<MeasurementRow>((from, to) =>
        supabase
          .from('body_measurements')
          .select('id,measured_at,local_date,weight_kg')
          .is('deleted_at', null)
          .order('measured_at')
          .order('id')
          .range(from, to),
      );
      return rows.map(rowToMeasurement);
    },
  });
}
