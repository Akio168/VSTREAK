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
