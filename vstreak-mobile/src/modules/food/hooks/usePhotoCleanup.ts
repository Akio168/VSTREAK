import { useEffect, useRef } from 'react';
import { useIsRestoring } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { removeFiles } from '@/core/offline/files';
import { useSyncStatus } from '@/core/offline/syncStatus';
import { useOnline } from '@/core/offline/useOnline';
import { useWriteRecord } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';
import type { ClockOptions } from '@/core/useToday';
import { PHOTO_BUCKET } from '@/modules/food/config';
import { photoPath, removedPhotoWrite } from '@/modules/food/mappers';

type PhotoRow = { id: string; meal_id: string; position: number };

/** Photos that are still listed although their meal is deleted. */
async function leftoverPhotos(): Promise<PhotoRow[]> {
  const { data, error } = await supabase
    .from('food_photos')
    .select('id,meal_id,position,food_meals!inner(deleted_at)')
    .is('deleted_at', null)
    .not('food_meals.deleted_at', 'is', null)
    .limit(100);
  if (error) throw new Error(error.message);
  return data as PhotoRow[];
}

/**
 * Removes the files of deleted meals and then marks their rows. It works from the database, so it makes up for
 * a removal that failed or was cut off by a sign-out. Mounted once, by the dashboard section.
 */
export function usePhotoCleanup(options?: ClockOptions): void {
  const { session } = useAuth();
  const userId = session?.user.id;
  const online = useOnline();
  const isRestoring = useIsRestoring();
  // Uploads count too: a file must not arrive after its removal.
  const idle = useSyncStatus().pending === 0;
  const { mutate: write } = useWriteRecord();
  // A mark that the database refuses must not start the same removal again and again.
  const marked = useRef(new Set<string>());
  const clock = useRef(options?.now);

  useEffect(() => {
    if (!userId || !online || !idle || isRestoring) return;
    let stale = false;
    const run = async () => {
      const rows = (await leftoverPhotos()).filter((row) => !marked.current.has(row.id));
      if (stale || rows.length === 0) return;
      await removeFiles(PHOTO_BUCKET, rows.map((row) => photoPath(userId, row.id)));
      // Signed out meanwhile: a write queued now would outlive the clearing of the queue.
      if (stale) return;
      const now = (clock.current?.() ?? new Date()).toISOString();
      for (const row of rows) {
        marked.current.add(row.id);
        write(removedPhotoWrite(row, userId, now));
      }
    };
    // Nothing to show: it is tried again the next time.
    run().catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [userId, online, idle, isRestoring, write]);
}
