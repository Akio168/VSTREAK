import { QueryClient, onlineManager } from '@tanstack/react-query';
import { clearUserData } from '@/core/offline/clearUserData';

test('clears cached queries and the persisted copy', async () => {
  const client = new QueryClient();
  client.setQueryData(['pr_records'], [{ id: '1' }]);
  const persister = { removeClient: jest.fn().mockResolvedValue(undefined) };

  await clearUserData(client, persister);

  expect(client.getQueryData(['pr_records'])).toBeUndefined();
  expect(persister.removeClient).toHaveBeenCalledTimes(1);
});

test('clears queued write mutations from the mutation cache', async () => {
  onlineManager.setOnline(false);
  const client = new QueryClient();
  const mutation = client.getMutationCache().build(client, {
    mutationKey: ['write'],
    mutationFn: async () => undefined,
  });
  void mutation.execute({ table: 't', row: { id: '1' } }).catch(() => {});
  expect(client.getMutationCache().getAll()).toHaveLength(1);
  expect(client.getMutationCache().getAll()[0].state.isPaused).toBe(true);
  const persister = { removeClient: jest.fn().mockResolvedValue(undefined) };

  await clearUserData(client, persister);

  expect(client.getMutationCache().getAll()).toHaveLength(0);
  onlineManager.setOnline(true);
});

const persisterThat = (removeClient: () => Promise<void>) => ({ removeClient: jest.fn(removeClient) });

test('removes local files after the caches', async () => {
  const client = new QueryClient();
  client.setQueryData(['food'], 1);
  const persister = persisterThat(async () => undefined);
  const clearFiles = jest.fn(() => {
    expect(client.getQueryData(['food'])).toBeUndefined();
    expect(persister.removeClient).toHaveBeenCalled();
  });

  await clearUserData(client, persister, clearFiles);

  expect(clearFiles).toHaveBeenCalledTimes(1);
});

test.each([
  [
    'throws',
    () => {
      throw new Error('x');
    },
  ],
  ['rejects', () => Promise.reject(new Error('x'))],
])('signing out still succeeds when removing files %s', async (_name, clearFiles) => {
  await expect(clearUserData(new QueryClient(), persisterThat(async () => undefined), clearFiles)).resolves.toBeUndefined();
});

test('removes local files even when the persisted copy cannot be removed', async () => {
  const persister = persisterThat(() => Promise.reject(new Error('storage')));
  const clearFiles = jest.fn();

  await expect(clearUserData(new QueryClient(), persister, clearFiles)).rejects.toThrow('storage');

  expect(clearFiles).toHaveBeenCalledTimes(1);
});
