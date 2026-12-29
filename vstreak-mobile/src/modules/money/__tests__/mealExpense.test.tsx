import { act, render } from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { localDateString } from '@/core/dates';
import { MealExpenseProvider, MealExpenseValueOf, type MealExpenseValue } from '@/core/money/mealExpense';
import { supabase } from '@/core/supabase/client';
import { entry } from '@/modules/money/fixtures';
import { moneyKeys } from '@/modules/money/keys';
import { MoneyMealExpense } from '@/modules/money/MealExpense';
import { flush, setup } from '@/modules/money/testing';
import type { Entry } from '@/modules/money/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
let mockProfile: { timezone: string; currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({
  useProfile: () => ({ data: mockProfile, isError: false, fetchStatus: 'idle', refetch: jest.fn() }),
}));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const today = localDateString(new Date(), 'UTC');
const meal = { id: 'm1', title: 'Chicken rice, Kopi', localDate: today };
const expense = (over: Partial<Entry> = {}) => entry('m1', { localDate: today, source: 'meal', ...over });

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = { timezone: 'UTC' };
  onlineManager.setOnline(false);
});
afterEach(() => onlineManager.setOnline(true));

async function start({ entries, mealId = 'm1' }: { entries?: Entry[]; mealId?: string | null } = {}) {
  const { client, wrapper } = setup();
  if (entries) client.setQueryData(moneyKeys.entries('u1'), entries);
  client.setQueryData(moneyKeys.budgets('u1'), []);
  let value: MealExpenseValue | undefined;
  await render(
    <MealExpenseProvider source={MoneyMealExpense}>
      <MealExpenseValueOf mealId={mealId}>
        {(given) => {
          value = given;
          return null;
        }}
      </MealExpenseValueOf>
    </MealExpenseProvider>,
    { wrapper },
  );
  await act(flush);
  const save = async (amountMinor: number | null) => {
    let result!: ReturnType<MealExpenseValue['save']>;
    await act(async () => {
      result = value!.save(meal, amountMinor);
      await flush();
    });
    return result;
  };
  return { client, value: () => value!, save };
}

const rows = (client: QueryClient) =>
  client
    .getMutationCache()
    .getAll()
    .map((m) => (m.state.variables as { row: Record<string, unknown> }).row);
const cached = (client: QueryClient) => client.getQueryData<Entry[]>(moneyKeys.entries('u1'));

test('a first price is a food expense from a meal, with the meal’s id and date', async () => {
  const { client, value, save } = await start({ entries: [] });
  expect(value()).toMatchObject({ price: null, failed: false, currency: 'SGD' });
  expect(await save(550)).toMatchObject({ ok: true });
  expect(rows(client)).toEqual([
    expect.objectContaining({
      id: 'm1',
      user_id: 'u1',
      kind: 'expense',
      category: 'food',
      source: 'meal',
      title: 'Chicken rice, Kopi',
      local_date: today,
      amount_minor: 550,
      deleted_at: null,
    }),
  ]);
  expect(value().price).toEqual({ amountMinor: 550, currency: 'SGD' });
});

test('a title longer than 80 characters is cut', async () => {
  const { client, value } = await start({ entries: [] });
  await act(async () => {
    value().save({ ...meal, title: 'x'.repeat(90) }, 100);
    await flush();
  });
  expect(rows(client)[0].title).toBe('x'.repeat(80));
});

test('changing a price keeps what was corrected in Money, the currency included', async () => {
  mockProfile = { timezone: 'UTC', currency: 'MYR' };
  const corrected = expense({ title: 'Dinner out', category: 'shopping', localDate: today, amountMinor: 550 });
  const { client, value, save } = await start({ entries: [corrected] });
  expect(value()).toMatchObject({ price: { amountMinor: 550, currency: 'SGD' }, currency: 'SGD' });
  await save(700);
  expect(rows(client)).toEqual([
    expect.objectContaining({ title: 'Dinner out', category: 'shopping', currency: 'SGD', amount_minor: 700, source: 'meal' }),
  ]);
});

test('clearing removes the expense, and a price added again brings the row back in the currency of that time', async () => {
  const { client, value, save } = await start({ entries: [] });
  await save(550);
  await save(null);
  expect(value().price).toBeNull();
  expect(cached(client)).toEqual([]);
  expect(rows(client).at(-1)).toMatchObject({ id: 'm1', deleted_at: expect.any(String) });
  mockProfile = { timezone: 'UTC', currency: 'MYR' };
  // Any change of data renders the supplier again, which reads the new setting.
  await act(async () => {
    client.setQueryData(moneyKeys.budgets('u1'), [{ currency: 'MYR', monthlyMinor: 1 }]);
    await flush();
  });
  await save(900);
  expect(rows(client).at(-1)).toMatchObject({ id: 'm1', deleted_at: null, currency: 'MYR', amount_minor: 900 });
  expect(value().price).toEqual({ amountMinor: 900, currency: 'MYR' });
});

test('clearing a price that is not there writes nothing', async () => {
  const { client, save } = await start({ entries: [] });
  expect(await save(null)).toEqual({ ok: true });
  expect(rows(client)).toEqual([]);
});

test('a meal not saved yet can be priced offline before the list has loaded', async () => {
  const { client, value, save } = await start({ mealId: null });
  expect(value()).toMatchObject({ price: null, failed: false });
  expect(await save(550)).toMatchObject({ ok: true });
  expect(rows(client)).toEqual([expect.objectContaining({ id: 'm1', source: 'meal', deleted_at: null })]);
});

test.each([null, 'm1'])('without a profile the price of meal %s is not known, so none is taken', async (mealId) => {
  mockProfile = undefined;
  const { value } = await start({ entries: [], mealId });
  expect(value().price).toBeUndefined();
});

test('a saved meal whose list did not load says so and writes nothing', async () => {
  const { client, value, save } = await start();
  expect(value()).toMatchObject({ price: undefined, failed: true });
  expect(await save(550)).toMatchObject({ ok: false });
  expect(rows(client)).toEqual([]);
});

test('an income with the meal’s id is not the price of the meal', async () => {
  const { value } = await start({ entries: [expense({ kind: 'income', amountMinor: 900 })] });
  expect(value()).toMatchObject({ price: null, failed: false, currency: 'SGD' });
});

test('a price is not saved over an entry that was changed to income', async () => {
  const { client, save } = await start({ entries: [expense({ kind: 'income', amountMinor: 900 })] });
  expect(await save(550)).toMatchObject({ ok: false });
  expect(rows(client)).toEqual([]);
});

test('a saved meal whose list is still loading has no price yet', async () => {
  onlineManager.setOnline(true);
  const chain: Record<string, jest.Mock> = {};
  for (const name of ['select', 'is', 'gte', 'order']) chain[name] = jest.fn(() => chain);
  chain.range = jest.fn(() => new Promise(() => undefined));
  jest.mocked(supabase.from).mockReturnValue(chain as never);
  const { value } = await start();
  expect(value()).toMatchObject({ price: undefined, failed: false });
});

test('with no supplier there is no value', async () => {
  const given = jest.fn(() => null);
  await render(<MealExpenseValueOf mealId="m1">{given}</MealExpenseValueOf>);
  expect(given).toHaveBeenCalledWith(undefined);
});
