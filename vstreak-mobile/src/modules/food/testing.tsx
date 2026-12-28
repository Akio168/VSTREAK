// Shared by the tests of this module's hooks. Nothing in the app imports it.
import type { ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createAppQueryClient } from '@/core/offline/OfflineProvider';
import { MealExpenseProvider, type MealExpenseSource, type MealExpenseValue } from '@/core/money/mealExpense';
import type { FoodItem, Meal } from '@/modules/food/types';

export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function setup(): { client: QueryClient; wrapper: (props: { children: ReactNode }) => ReactNode } {
  const client = createAppQueryClient();
  client.setDefaultOptions({ queries: { gcTime: Infinity, retry: false, networkMode: 'offlineFirst' }, mutations: { gcTime: Infinity } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

export const item = (id: string, over: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: 'Rice',
  portion: '1 bowl',
  kcal: 200,
  proteinG: 4,
  carbsG: 44,
  fatG: null,
  isEstimate: false,
  ...over,
});

export const meal = (id: string, over: Partial<Meal> = {}): Meal => ({
  id,
  eatenAt: '2026-12-21T07:00:00.000Z',
  localDate: '2026-12-21',
  note: '',
  items: [item(`${id}-i1`)],
  photos: [],
  ...over,
});

/** Stands in for the module that keeps prices. Change `value` and render again to change what it says. */
export function fakeExpenses(over: Partial<MealExpenseValue> = {}) {
  const save = jest.fn<ReturnType<MealExpenseValue['save']>, Parameters<MealExpenseValue['save']>>(() => ({ ok: true }));
  const fake = { save, value: { price: null, failed: false, currency: 'SGD', save, ...over } as MealExpenseValue };
  const Source: MealExpenseSource = ({ children }) => <>{children(fake.value)}</>;
  const wrapper = ({ children }: { children: ReactNode }) => <MealExpenseProvider source={Source}>{children}</MealExpenseProvider>;
  return { ...fake, save, wrapper, set: (next: Partial<MealExpenseValue>) => (fake.value = { ...fake.value, ...next }) };
}
