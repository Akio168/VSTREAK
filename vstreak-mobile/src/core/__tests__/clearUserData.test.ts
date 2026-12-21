import { QueryClient } from '@tanstack/react-query';
import { clearUserData } from '@/core/offline/clearUserData';

test('clears cached queries and the persisted copy', async () => {
  const client = new QueryClient();
  client.setQueryData(['pr_records'], [{ id: '1' }]);
  const persister = { removeClient: jest.fn().mockResolvedValue(undefined) };

  await clearUserData(client, persister);

  expect(client.getQueryData(['pr_records'])).toBeUndefined();
  expect(persister.removeClient).toHaveBeenCalledTimes(1);
});
