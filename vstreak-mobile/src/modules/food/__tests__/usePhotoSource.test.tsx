import { act, renderHook, waitFor } from '@testing-library/react-native';
import { MutationObserver, onlineManager } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { FILE_WRITE_KEY, clearPendingUploads, stageUpload, type UploadRequest } from '@/core/offline/files';
import { supabase } from '@/core/supabase/client';
import { usePhotoSource } from '@/modules/food/hooks/usePhotoSource';
import { flush, setup } from '@/modules/food/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { storage: { from: jest.fn() } } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const createSignedUrl = jest.fn();
const upload = jest.fn();
const cacheKey = 'u1/p1.jpg';

beforeEach(() => {
  jest.clearAllMocks();
  clearPendingUploads();
  onlineManager.setOnline(true);
  createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/p1' }, error: null });
  upload.mockResolvedValue({ data: {}, error: null });
  (supabase.storage.from as jest.Mock).mockReturnValue({ createSignedUrl, upload });
});
afterEach(() => onlineManager.setOnline(true));

async function stage() {
  const source = new File(Paths.cache, 'source.jpg');
  source.create({ overwrite: true });
  await stageUpload(source.uri, 'p1.jpg');
}

test('gives a signed link, keyed by the path', async () => {
  let release!: (value: unknown) => void;
  createSignedUrl.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
  const { wrapper } = setup();
  const { result } = await renderHook(() => usePhotoSource({ id: 'p1' }), { wrapper });
  expect(result.current).toBeUndefined();
  release({ data: { signedUrl: 'https://signed/p1' }, error: null });
  await waitFor(() => expect(result.current).toEqual({ uri: 'https://signed/p1', cacheKey }));
  expect(supabase.storage.from).toHaveBeenCalledWith('food-photos');
  expect(createSignedUrl).toHaveBeenCalledWith(cacheKey, 3600);
});

test('shows the local copy while it waits, and the link once it is uploaded', async () => {
  await stage();
  const { wrapper, client } = setup();
  const { result } = await renderHook(() => usePhotoSource({ id: 'p1' }), { wrapper });
  expect(result.current?.uri).toContain('pending-uploads/p1.jpg');
  expect(result.current?.cacheKey).toBe(cacheKey);
  expect(createSignedUrl).not.toHaveBeenCalled();

  await act(async () => {
    await new MutationObserver<void, Error, UploadRequest>(client, { mutationKey: FILE_WRITE_KEY }).mutate({
      bucket: 'food-photos',
      path: cacheKey,
      localName: 'p1.jpg',
    });
    await flush();
  });
  await waitFor(() => expect(result.current).toEqual({ uri: 'https://signed/p1', cacheKey }));
});

test('a file that does not exist gives null', async () => {
  createSignedUrl.mockResolvedValue({ data: null, error: { message: 'Object not found' } });
  const { wrapper } = setup();
  const { result } = await renderHook(() => usePhotoSource({ id: 'p1' }), { wrapper });
  await waitFor(() => expect(result.current).toBeNull());
});
