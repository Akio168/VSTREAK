import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { needsTimezoneSync, useProfile } from '@/core/profile/profile';
import { useWriteRecord } from '@/core/offline/writes';

/** Sets the profile time zone from the device the first time it is still the UTC default. */
export function useTimezoneSync(): void {
  const { data: profile } = useProfile();
  const { mutate } = useWriteRecord();
  const queryClient = useQueryClient();
  const done = useRef(false);

  useEffect(() => {
    if (!profile || done.current) return;
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof device !== 'string') return;
    if (!needsTimezoneSync(profile.timezone, device)) return;
    done.current = true;
    mutate(
      { table: 'profiles', row: { id: profile.id, timezone: device } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile', profile.id] }) },
    );
  }, [profile, mutate, queryClient]);
}
