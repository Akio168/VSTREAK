import { MutationObserver, QueryClient, QueryObserver, dehydrate, hydrate, onlineManager } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import {
  FILE_WRITE_KEY,
  clearPendingUploads,
  discardPendingUpload,
  pendingUploadUri,
  removeFiles,
  runUpload,
  stageUpload,
  type UploadRequest,
} from '@/core/offline/files';
import { createAppQueryClient } from '@/core/offline/OfflineProvider';
import { serializePersistedClient, shouldPersistMutation } from '@/core/offline/persistOptions';
import { WRITE_KEY, type WriteRequest } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn(), storage: { from: jest.fn() } } }));

// The file system is the in-memory one that jest-expo supplies.
const upload = jest.fn();
const remove = jest.fn();
const upsert = jest.fn();
const bucket = supabase.storage.from as jest.Mock;

const request: UploadRequest = { bucket: 'food-photos', path: 'u1/p1.jpg', localName: 'p1.jpg' };
const bytes = [0xff, 0xd8, 0xff, 0xd9];
const source = new File(Paths.cache, 'picked.jpg');

async function stage(localName = request.localName) {
  source.create({ overwrite: true });
  source.write(new Uint8Array(bytes));
  await stageUpload(source.uri, localName);
}

const clients: QueryClient[] = [];
function appClient() {
  const client = createAppQueryClient();
  clients.push(client);
  return client;
}
const send = (client: QueryClient, variables: UploadRequest = request) =>
  new MutationObserver<void, Error, UploadRequest>(client, { mutationKey: FILE_WRITE_KEY }).mutate(variables);

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  jest.clearAllMocks();
  upload.mockResolvedValue({ data: {}, error: null });
  remove.mockResolvedValue({ data: [], error: null });
  upsert.mockResolvedValue({ error: null });
  bucket.mockReturnValue({ upload, remove });
  (supabase.from as jest.Mock).mockReturnValue({ upsert });
  clearPendingUploads();
  onlineManager.setOnline(true);
});

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
  onlineManager.setOnline(true);
});

describe('staging', () => {
  test('keeps a copy until it is discarded', async () => {
    expect(pendingUploadUri('p1.jpg')).toBeNull();
    await stage();
    const uri = pendingUploadUri('p1.jpg');
    expect(uri).toContain('pending-uploads/p1.jpg');
    expect(uri).toContain(Paths.document.uri);
    discardPendingUpload('p1.jpg');
    expect(pendingUploadUri('p1.jpg')).toBeNull();
    expect(() => discardPendingUpload('p1.jpg')).not.toThrow();
  });

  test('staging the same name again replaces the copy', async () => {
    await stage();
    await expect(stage()).resolves.toBeUndefined();
  });

  test('clearing removes every waiting file and the folder', async () => {
    await stage('a.jpg');
    await stage('b.jpg');
    clearPendingUploads();
    expect(pendingUploadUri('a.jpg')).toBeNull();
    expect(pendingUploadUri('b.jpg')).toBeNull();
    expect(new Directory(Paths.document, 'pending-uploads').exists).toBe(false);
    expect(() => clearPendingUploads()).not.toThrow();
  });
});

describe('runUpload', () => {
  test('sends the bytes as JPEG without overwriting, then deletes the local copy', async () => {
    await stage();
    await runUpload(request);
    expect(bucket).toHaveBeenCalledWith('food-photos');
    const [path, body, options] = upload.mock.calls[0];
    expect(path).toBe('u1/p1.jpg');
    expect([...new Uint8Array(body)]).toEqual(bytes);
    expect(options).toEqual({ contentType: 'image/jpeg', upsert: false });
    expect(pendingUploadUri('p1.jpg')).toBeNull();
  });

  test.each([
    ['status 409', { message: 'exists', status: 409, statusCode: '409' }],
    ['HTTP 400 with statusCode 409', { message: 'exists', status: 400, statusCode: '409' }],
    ['status 409 with a named code', { message: 'exists', status: 409, statusCode: 'ResourceAlreadyExists' }],
  ])('a file that is already there counts as done: %s', async (_name, error) => {
    upload.mockResolvedValue({ data: null, error });
    await stage();
    await expect(runUpload(request)).resolves.toBeUndefined();
    expect(pendingUploadUri('p1.jpg')).toBeNull();
  });

  test('a failure keeps the local copy', async () => {
    upload.mockResolvedValue({ data: null, error: { message: 'too big', status: 400, statusCode: '413' } });
    await stage();
    await expect(runUpload(request)).rejects.toMatchObject({ message: 'too big', status: 413 });
    expect(pendingUploadUri('p1.jpg')).not.toBeNull();
  });

  test('a missing local file is done, and nothing is sent', async () => {
    await expect(runUpload(request)).resolves.toBeUndefined();
    expect(upload).not.toHaveBeenCalled();
  });
});

describe('removeFiles', () => {
  test('removes the paths from the bucket', async () => {
    await removeFiles('food-photos', ['u1/a.jpg']);
    expect(bucket).toHaveBeenCalledWith('food-photos');
    expect(remove).toHaveBeenCalledWith(['u1/a.jpg']);
  });

  test('rejects when storage reports an error', async () => {
    remove.mockResolvedValue({ data: null, error: { message: 'denied', status: 403 } });
    await expect(removeFiles('food-photos', ['u1/a.jpg'])).rejects.toThrow('denied');
  });
});

describe('the queue', () => {
  afterEach(() => jest.useRealTimers());

  test('a lost connection keeps the local copy and is retried without limit', async () => {
    await stage();
    jest.useFakeTimers();
    // What storage-js reports when fetch itself fails: no status at all.
    upload.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    void send(appClient()).catch(() => undefined);
    await jest.advanceTimersByTimeAsync(5 * 60_000);
    expect(upload.mock.calls.length).toBeGreaterThan(4);
    expect(pendingUploadUri('p1.jpg')).not.toBeNull();
  });

  test('a refused upload stops after three retries and keeps the local copy', async () => {
    await stage();
    jest.useFakeTimers();
    upload.mockResolvedValue({ data: null, error: { message: 'too big', status: 400, statusCode: '413' } });
    void send(appClient()).catch(() => undefined);
    await jest.advanceTimersByTimeAsync(5 * 60_000);
    expect(upload).toHaveBeenCalledTimes(4);
    expect(pendingUploadUri('p1.jpg')).not.toBeNull();
  });

  test('a waiting upload does not hold back a normal write', async () => {
    await stage();
    upload.mockReturnValue(new Promise(() => undefined));
    const client = appClient();
    void send(client);
    await new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY }).mutate({
      table: 'food_meals',
      row: { id: 'm' },
    });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  describe('refreshing does not wait for uploads', () => {
    const write = (client: QueryClient) =>
      new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY }).mutate({
        table: 'food_meals',
        row: { id: 'm' },
      });

    test('resuming waits for the row writes only', async () => {
      await stage();
      upload.mockReturnValue(new Promise(() => undefined));
      onlineManager.setOnline(false);
      const client = appClient();
      void send(client);
      void write(client);
      await settled();
      onlineManager.setOnline(true);

      await client.resumePausedMutations();

      expect(upload).toHaveBeenCalledTimes(1);
      expect(upsert).toHaveBeenCalledTimes(1);
    });

    test('a stale query is refetched on reconnect while an upload hangs', async () => {
      await stage();
      upload.mockReturnValue(new Promise(() => undefined));
      const client = appClient();
      client.mount();
      let version = 0;
      const observer = new QueryObserver(client, { queryKey: ['meals'], queryFn: async () => ++version, staleTime: 0 });
      const unsubscribe = observer.subscribe(() => undefined);
      await settled();
      onlineManager.setOnline(false);
      void send(client);
      await settled();

      onlineManager.setOnline(true);
      await settled();

      expect(upload).toHaveBeenCalledTimes(1);
      expect(client.getQueryData(['meals'])).toBe(2);
      unsubscribe();
      client.unmount();
    });
  });

  test('an upload whose local copy was discarded sends nothing', async () => {
    await stage();
    onlineManager.setOnline(false);
    const client = appClient();
    const done = send(client);
    discardPendingUpload('p1.jpg');
    onlineManager.setOnline(true);
    await client.resumePausedMutations();
    await done;
    expect(upload).not.toHaveBeenCalled();
  });

  test('an upload made offline survives a restart, and only its name is stored', async () => {
    await stage();
    onlineManager.setOnline(false);
    const before = appClient();
    void send(before).catch(() => undefined);
    // Wait until it is paused, as the app is killed while offline, not in the same instant.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(before.getMutationCache().getAll()[0].state.isPaused).toBe(true);

    const stored = serializePersistedClient({
      timestamp: Date.now(),
      buster: '1',
      clientState: dehydrate(before, { shouldDehydrateMutation: shouldPersistMutation }),
    });
    expect(stored).toContain('"localName":"p1.jpg"');
    expect(JSON.parse(stored).clientState.mutations[0].state.variables).toEqual(request);
    expect(stored).not.toContain('255,216');
    expect(stored).not.toContain(Buffer.from(bytes).toString('base64'));
    before.clear();

    const after = appClient();
    hydrate(after, JSON.parse(stored).clientState);
    expect(upload).not.toHaveBeenCalled();
    onlineManager.setOnline(true);
    await after.resumePausedMutations();
    await settled();

    expect(upload).toHaveBeenCalledTimes(1);
    expect(upsert).not.toHaveBeenCalled();
    expect(pendingUploadUri('p1.jpg')).toBeNull();
  });
});
