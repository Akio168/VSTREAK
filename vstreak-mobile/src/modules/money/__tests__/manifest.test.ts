import { registry } from '@/modules';
import { moneyManifest } from '@/modules/money/manifest';
import { MoneyMealExpense } from '@/modules/money/MealExpense';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The other modules' widgets reach the client through their hooks.
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

test('the Money tab comes after Food, under a wallet, with no widget and no action', () => {
  expect(moneyManifest).toMatchObject({ id: 'money', title: 'Money', route: 'money', icon: 'wallet-outline', tabOrder: 30 });
  expect(moneyManifest.widgets).toBeUndefined();
  expect(moneyManifest.action).toBeUndefined();
  expect(registry.tabs().map((m) => m.id)).toEqual(['gym', 'food', 'money', 'tasks']);
});

test('Money keeps the price of a meal', () => {
  expect(registry.mealExpense()).toBe(MoneyMealExpense);
});
