import { Image } from 'expo-image';
import { clearLocalFiles } from '@/core/offline/clearLocalFiles';
import { clearPendingUploads } from '@/core/offline/files';
import { clearPhotoCache } from '@/core/photos/photoCache';

jest.mock('@/core/offline/files', () => ({ clearPendingUploads: jest.fn() }));
jest.mock('@/core/photos/photoCache', () => ({ clearPhotoCache: jest.fn() }));
jest.mock('expo-image', () => ({ Image: { clearMemoryCache: jest.fn(), clearDiskCache: jest.fn() } }));

beforeEach(() => jest.resetAllMocks());

test('removes waiting uploads, cached photo copies and both image caches', async () => {
  await clearLocalFiles();
  expect(clearPendingUploads).toHaveBeenCalledTimes(1);
  expect(clearPhotoCache).toHaveBeenCalledTimes(1);
  expect(Image.clearMemoryCache).toHaveBeenCalledTimes(1);
  expect(Image.clearDiskCache).toHaveBeenCalledTimes(1);
});

test('one failure does not stop the others', async () => {
  (clearPendingUploads as jest.Mock).mockImplementation(() => {
    throw new Error('folder');
  });
  (Image.clearMemoryCache as jest.Mock).mockRejectedValue(new Error('memory'));
  await expect(clearLocalFiles()).resolves.toBeUndefined();
  expect(Image.clearDiskCache).toHaveBeenCalledTimes(1);
});
