import { foodManifest } from '@/modules/food/manifest';
import { FoodWidget } from '@/modules/food/widgets/FoodWidget';
import { registry } from '@/modules';

// The widgets reach the client through their hooks.
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

test('the food module has its identity and one widget', () => {
  expect(foodManifest).toMatchObject({ id: 'food', title: 'Food', route: 'food', icon: 'restaurant-outline', tabOrder: 20 });
  expect(foodManifest.widgets).toEqual([{ id: 'food-today', order: 15, title: 'Food today', Component: FoodWidget }]);
});

test('the Food tab comes after the Gym tab', () => {
  expect(registry.tabs().map((m) => m.id)).toEqual(['gym', 'food']);
});

test('the food section stands between the week and the gym numbers', () => {
  expect(registry.widgets().map((w) => w.id).slice(0, 3)).toEqual(['gym-week', 'food-today', 'gym-numbers']);
});
