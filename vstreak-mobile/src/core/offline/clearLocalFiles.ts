import { Image } from 'expo-image';
import { clearPendingUploads } from '@/core/offline/files';

/** Removes the signed-out user's waiting uploads and cached pictures. One failure does not stop the others. */
export async function clearLocalFiles(): Promise<void> {
  await Promise.allSettled([
    (async () => clearPendingUploads())(),
    (async () => Image.clearMemoryCache())(),
    (async () => Image.clearDiskCache())(),
  ]);
}
