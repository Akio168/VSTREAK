import { registry } from '@/modules';
import { tasksManifest } from '@/modules/tasks/manifest';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The other modules' widgets reach the client through their hooks.
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

test('the Tasks tab comes last, with no widget and no action', () => {
  expect(tasksManifest).toMatchObject({ id: 'tasks', title: 'Tasks', route: 'tasks', tabOrder: 40 });
  expect(tasksManifest.widgets).toBeUndefined();
  expect(tasksManifest.action).toBeUndefined();
  expect(registry.tabs().at(-1)).toBe(tasksManifest);
});
