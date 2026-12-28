import { act, renderHook } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { usePendingRowIds } from '@/core/offline/syncStatus';
import { useWriteRecord } from '@/core/offline/writes';
import { flush, setup } from '@/modules/money/testing';

jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

afterEach(() => onlineManager.setOnline(true));

test('names the rows of one table that are waiting for a connection', async () => {
  const { client, wrapper } = setup();
  const { result } = await renderHook(() => ({ ids: usePendingRowIds('money_entries'), write: useWriteRecord() }), { wrapper });
  await act(async () => {
    onlineManager.setOnline(false);
    result.current.write.mutate({ table: 'money_entries', row: { id: 'a' } });
    result.current.write.mutate({ table: 'meals', row: { id: 'b' } });
    await flush();
  });
  expect([...result.current.ids]).toEqual(['a']);
  await act(async () => client.clear());
});
