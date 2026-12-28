import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useFoodLoad } from '@/modules/food/hooks/useFoodLoad';
import { setup } from '@/modules/food/testing';

const mockFrom = jest.fn();
jest.mock('@/core/supabase/client', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/useNow', () => ({ useNow: () => new Date('2026-12-21T12:00:00.000Z') }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));

let broken: string[];

/** A query builder that answers, or fails, for its table when awaited. */
function answer(table: string) {
  const result = () =>
    broken.includes(table)
      ? { data: null, error: { message: 'no network' } }
      : { data: table === 'profiles' ? { timezone: 'UTC' } : table === 'food_meals' ? [] : null, error: null };
  const builder: Record<string, unknown> = {
    then: (done: (value: unknown) => unknown, fail: (e: unknown) => unknown) => Promise.resolve(result()).then(done, fail),
  };
  for (const name of ['select', 'eq', 'is', 'gte', 'order', 'range', 'single', 'maybeSingle']) builder[name] = () => builder;
  return builder;
}

const asked = (table: string) => mockFrom.mock.calls.filter(([name]) => name === table).length;

beforeEach(() => {
  jest.clearAllMocks();
  broken = [];
  mockFrom.mockImplementation(answer);
});
afterEach(() => onlineManager.setOnline(true));

test.each(['food_meals', 'food_settings', 'profiles'])('reports a failed load of %s, and a retry recovers', async (table) => {
  broken = [table];
  const { wrapper } = setup();
  const { result } = await renderHook(() => useFoodLoad(), { wrapper });
  await waitFor(() => expect(result.current.failed).toBe(true));

  broken = [];
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.failed).toBe(false));
  expect(asked(table)).toBe(2);
});

test('does not ask for the meals before the profile has given the date', async () => {
  broken = ['profiles'];
  const { wrapper } = setup();
  const { result } = await renderHook(() => useFoodLoad(), { wrapper });
  await waitFor(() => expect(result.current.failed).toBe(true));
  await act(async () => result.current.retry());
  await waitFor(() => expect(asked('profiles')).toBe(2));
  expect(asked('food_meals')).toBe(0);
});

test('is not failed when everything loads', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useFoodLoad(), { wrapper });
  expect(result.current.failed).toBe(false);
  await waitFor(() => expect(asked('food_meals')).toBe(1));
  expect(result.current.failed).toBe(false);
});

// The app retries a query, and offline the retry pauses before there is an error.
test('counts a load paused offline as failed', async () => {
  broken = ['profiles', 'food_settings'];
  onlineManager.setOnline(false);
  const { client, wrapper } = setup();
  client.setDefaultOptions({ queries: { gcTime: Infinity, retry: 2, retryDelay: 1, networkMode: 'offlineFirst' } });
  const { result, unmount } = await renderHook(() => useFoodLoad(), { wrapper });
  await waitFor(() => expect(result.current.failed).toBe(true));
  await unmount();
  client.clear();
});
