import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { useWriteRecord } from '@/core/offline/writes';
import { profileKey } from '@/core/profile/keys';
import type { Profile } from '@/core/profile/profile';

export type ProfileChanges = Partial<
  Pick<Profile, 'display_name' | 'date_of_birth' | 'gender' | 'height_cm' | 'weight_unit' | 'currency'>
>;

/**
 * Edits profile fields: updates the loaded profile cache first, then upserts only the changed columns
 * plus the id (the profile row always exists, created by the signup trigger).
 */
export function useUpdateProfile(): (changes: ProfileChanges) => void {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const write = useWriteRecord();
  const userId = session?.user.id;

  return useCallback(
    (changes: ProfileChanges) => {
      if (!userId) return;
      if (queryClient.getQueryData(profileKey(userId)) !== undefined) {
        void queryClient.cancelQueries({ queryKey: profileKey(userId) });
      }
      queryClient.setQueryData<Profile>(profileKey(userId), (cur) => cur && { ...cur, ...changes });
      write.mutate({ table: 'profiles', row: { id: userId, ...changes } });
    },
    [queryClient, userId, write.mutate],
  );
}
