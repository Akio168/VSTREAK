import { onlineManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import { useWriteRecord } from '@/core/offline/writes';
import { useWaitingTasks } from '@/modules/tasks/components/useWaitingTasks';
import { flush, setup } from '@/modules/tasks/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

afterEach(() => onlineManager.setOnline(true));

test('a task and what happened to one are both waiting while offline', async () => {
  const { client, wrapper } = setup();
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => ({ waiting: useWaitingTasks(), write: useWriteRecord() }), { wrapper });
  await act(async () => {
    result.current.write.mutate({ table: 'tasks', row: { id: 'a', user_id: 'u' } });
    result.current.write.mutate({ table: 'task_days', row: { task_id: 'b', local_date: '2026-12-30', user_id: 'u' } });
    await flush();
  });
  expect([...result.current.waiting].sort()).toEqual(['a', 'b:2026-12-30']);
  client.clear();
});
