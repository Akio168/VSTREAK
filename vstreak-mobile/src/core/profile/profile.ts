import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { isValidTimeZone } from '@/core/dates';
import { profileKey } from '@/core/profile/keys';
import { supabase } from '@/core/supabase/client';

export type Profile = {
  id: string;
  display_name: string | null;
  timezone: string;
  date_of_birth: string | null;
  gender: 'male' | 'female' | 'other' | null;
  height_cm: number | null;
  weight_unit: 'kg' | 'lb';
  /** ISO 4217 code. Missing from a profile cached before the column existed; read it with `useCurrency`. */
  currency: string;
};

/** New profiles start as UTC. Replace that with the phone's zone once. */
export function needsTimezoneSync(profileTimeZone: string, deviceTimeZone: string): boolean {
  return profileTimeZone === 'UTC' && deviceTimeZone !== 'UTC' && isValidTimeZone(deviceTimeZone);
}

export function useProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: profileKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).single();
      if (error) throw new Error(error.message);
      return data as Profile;
    },
  });
}
