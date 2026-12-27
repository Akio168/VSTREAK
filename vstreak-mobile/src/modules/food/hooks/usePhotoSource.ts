import { useMutationState, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { FILE_WRITE_KEY, pendingUploadUri } from '@/core/offline/files';
import { supabase } from '@/core/supabase/client';
import { PHOTO_BUCKET } from '@/modules/food/config';
import { foodKeys } from '@/modules/food/keys';
import { photoPath } from '@/modules/food/mappers';
import type { FoodPhoto } from '@/modules/food/types';

const LINK_SECONDS = 3600;
// A new link well before the old one expires.
const LINK_STALE_MS = 50 * 60_000;

/**
 * Where to show a saved photo from: the local copy while it waits for its upload, otherwise a signed link.
 * Undefined while loading, null when not available. The cache key is the same for both, so a photo that
 * was seen once can be shown offline.
 */
export function usePhotoSource(photo: FoodPhoto): { uri: string; cacheKey: string } | null | undefined {
  // The compiler would remember the file check, whose answer changes while the photo stays the same.
  'use no memo';
  const { session } = useAuth();
  const userId = session?.user.id;
  // Renders again when an upload finishes, which removes the local copy.
  useMutationState({ filters: { mutationKey: FILE_WRITE_KEY }, select: (mutation) => mutation.state.status });
  const local = pendingUploadUri(`${photo.id}.jpg`);
  const path = userId ? photoPath(userId, photo.id) : null;

  const link = useQuery({
    queryKey: foodKeys.photoUrl(userId, photo.id),
    enabled: path !== null && local === null,
    staleTime: LINK_STALE_MS,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path!, LINK_SECONDS);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
  });

  if (path === null) return undefined;
  const uri = local ?? link.data;
  if (uri !== undefined) return { uri, cacheKey: path };
  // Paused means offline with nothing cached.
  return link.isError || link.fetchStatus === 'paused' ? null : undefined;
}
