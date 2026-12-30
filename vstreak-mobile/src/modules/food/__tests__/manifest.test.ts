import { foodManifest } from '@/modules/food/manifest';
import { FoodWidget } from '@/modules/food/widgets/FoodWidget';
import { registry } from '@/modules';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The widgets reach the client through their hooks.
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

test('the food module has its identity and one widget', () => {
  expect(foodManifest).toMatchObject({ id: 'food', title: 'Food', route: 'food', icon: 'camera-outline', tabOrder: 20 });
  expect(foodManifest.widgets).toEqual([{ id: 'food-today', order: 15, title: 'Food today', Component: FoodWidget }]);
});

test('the Food tab comes after the Gym tab', () => {
  expect(registry.tabs().map((m) => m.id).slice(0, 2)).toEqual(['gym', 'food']);
});

test('the muscle map lies directly below the calories, above training', () => {
  expect(registry.widgets().map((w) => w.id).slice(0, 4)).toEqual(['gym-week', 'food-today', 'gym-muscles', 'gym-training']);
});

test('logging a meal is the action of the dashboard, under a camera', () => {
  expect(registry.action()).toEqual({ label: 'Log meal', icon: { symbol: 'camera', ion: 'camera-outline' }, route: '/food/add' });
});
