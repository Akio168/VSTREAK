import { Image } from 'expo-image';
import { clearPendingUploads } from '@/core/offline/files';
import { clearPhotoCache } from '@/core/photos/photoCache';

/** Removes the signed-out user's waiting uploads, photo copies and cached pictures. One failure does not stop the others. */
export async function clearLocalFiles(): Promise<void> {
  await Promise.allSettled([
    (async () => clearPendingUploads())(),
    (async () => clearPhotoCache())(),
    (async () => Image.clearMemoryCache())(),
    (async () => Image.clearDiskCache())(),
  ]);
}
