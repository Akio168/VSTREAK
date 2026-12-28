import { renderHook, waitFor } from '@testing-library/react-native';
import { supabase } from '@/core/supabase/client';
import { entry } from '@/modules/money/fixtures';
import { useBudgets } from '@/modules/money/hooks/useBudgets';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useSpending } from '@/modules/money/hooks/useSpending';
import { moneyKeys } from '@/modules/money/keys';
import { setup } from '@/modules/money/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
let mockProfile: { timezone: string; currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile, isError: false, refetch: jest.fn() }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const range = jest.fn();
const entriesQuery = { select: jest.fn(), is: jest.fn(), gte: jest.fn(), order: jest.fn(), range };
const eq = jest.fn();
const budgetsQuery = { select: jest.fn(() => ({ eq })) };
// 00:30 on 1 January 2027 in Singapore, still 2026 in UTC.
const now = () => new Date('2026-12-31T16:30:00Z');

const row = (id: string, localDate: string, amount: number) => ({
  id,
  kind: 'expense',
  amount_minor: amount,
  currency: 'SGD',
  category: 'food',
  title: '',
  local_date: localDate,
  logged_at: `${localDate}T04:00:00+00:00`,
  source: 'manual',
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  mockProfile = { timezone: 'Asia/Singapore' };
  for (const step of [entriesQuery.select, entriesQuery.is, entriesQuery.gte, entriesQuery.order]) step.mockReturnValue(entriesQuery);
  range.mockResolvedValue({ data: [row('a', '2026-02-01', 100), row('b', '2027-01-01', 300)], error: null });
  eq.mockResolvedValue({ data: [{ currency: 'SGD', monthly_minor: 90000 }], error: null });
  (supabase.from as jest.Mock).mockImplementation((table) => (table === 'money_entries' ? entriesQuery : budgetsQuery));
});

test('asks for the live entries of this month and the 11 before it, in a stable order', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useEntries({ now }), { wrapper });
  await waitFor(() => expect(result.current.data).toHaveLength(2));
  expect(entriesQuery.is).toHaveBeenCalledWith('deleted_at', null);
  expect(entriesQuery.gte).toHaveBeenCalledWith('local_date', '2026-02-01');
  expect(entriesQuery.order.mock.calls.map((c) => c[0])).toEqual(['local_date', 'id']);
  expect(result.current.data?.[0].loggedAt).toBe('2026-02-01T04:00:00.000Z');
});

test("reads the user's budgets", async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useBudgets(), { wrapper });
  await waitFor(() => expect(result.current.data).toEqual([{ currency: 'SGD', monthlyMinor: 90000 }]));
  expect(eq).toHaveBeenCalledWith('user_id', 'u1');
});

test('when the month rolls over, a cached entry from the month that drops out is left out', async () => {
  const { client, wrapper } = setup();
  client.setQueryData(moneyKeys.entries('u1'), [
    entry('gone', { localDate: '2026-01-31' }),
    entry('kept', { localDate: '2026-12-31' }),
  ]);
  client.setQueryData(moneyKeys.budgets('u1'), []);
  range.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderHook(() => ({ list: useEntries({ now }), spending: useSpending('month', { now }) }), { wrapper });
  expect(result.current.list.data?.map((e) => e.id)).toEqual(['kept']);
  expect(result.current.spending.data).toMatchObject({ spent: 0 });
  expect(result.current.spending.data?.months[4]).toEqual({ month: '2026-12', earned: 0, spent: 500 });
});

test('there is no summary, never zeros, until the profile, entries and budgets have loaded', async () => {
  mockProfile = undefined;
  eq.mockReturnValue(new Promise(() => undefined));
  const { wrapper } = setup();
  const { result, rerender } = await renderHook(() => useSpending('month', { now }), { wrapper });
  expect(result.current.data).toBeUndefined();
  mockProfile = { timezone: 'Asia/Singapore' };
  await rerender(undefined);
  await waitFor(() => expect(range).toHaveBeenCalled());
  expect(result.current.data).toBeUndefined();
});

test('a summary is in the profile currency, SGD when the profile has none', async () => {
  const { wrapper } = setup();
  const { result, rerender } = await renderHook(() => useSpending('month', { now }), { wrapper });
  await waitFor(() => expect(result.current.data).toMatchObject({ currency: 'SGD', spent: 300, budget: 90000 }));
  mockProfile = { timezone: 'Asia/Singapore', currency: 'MYR' };
  await rerender(undefined);
  expect(result.current.data).toMatchObject({ currency: 'MYR', spent: 0, budget: null, otherCurrencyEntries: 1 });
});

test('a failed load says so, and keeps what was cached', async () => {
  const { client, wrapper } = setup();
  client.setQueryData(moneyKeys.budgets('u1'), []);
  client.setQueryData(moneyKeys.entries('u1'), [entry('kept', { localDate: '2027-01-01' })], { updatedAt: 0 });
  range.mockResolvedValue({ data: null, error: { message: 'down' } });
  const { result } = await renderHook(() => useSpending('month', { now }), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toMatchObject({ spent: 500 });
});

test('signed out, nothing is asked for', async () => {
  mockUser = undefined;
  const { wrapper } = setup();
  const { result } = await renderHook(() => useSpending('year', { now }), { wrapper });
  expect(result.current.data).toBeUndefined();
  expect(supabase.from).not.toHaveBeenCalled();
});
