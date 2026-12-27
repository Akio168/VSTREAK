import { act, renderHook } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';
import { usePhotoCleanup } from '@/modules/food/hooks/usePhotoCleanup';
import { flush, setup } from '@/modules/food/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn(), storage: { from: jest.fn() } } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));

const limit = jest.fn();
const query = { select: jest.fn(), is: jest.fn(), not: jest.fn(), limit };
const upsert = jest.fn();
const remove = jest.fn();
const now = () => new Date('2026-12-21T08:00:00Z');
const row = { id: 'p1', meal_id: 'm1', position: 0 };

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await flush();
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  for (const step of [query.select, query.is, query.not]) step.mockReturnValue(query);
  // The database stops returning a row once it is marked.
  let marked = false;
  limit.mockImplementation(async () => ({ data: marked ? [] : [row], error: null }));
  upsert.mockImplementation(async () => {
    marked = true;
    return { error: null, status: 201 };
  });
  remove.mockResolvedValue({ data: [], error: null });
  (supabase.from as jest.Mock).mockReturnValue({ ...query, upsert });
  (supabase.storage.from as jest.Mock).mockReturnValue({ remove });
  onlineManager.setOnline(true);
});
afterEach(() => onlineManager.setOnline(true));

async function start() {
  const made = setup();
  const hook = await renderHook(() => usePhotoCleanup({ now }), { wrapper: made.wrapper });
  await settle();
  return { ...made, ...hook };
}

test('removes the files of deleted meals only, and only then marks the rows', async () => {
  await start();
  // Meals that are not deleted are filtered out by the database.
  expect(query.select).toHaveBeenCalledWith('id,meal_id,position,food_meals!inner(deleted_at)');
  expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  expect(query.not).toHaveBeenCalledWith('food_meals.deleted_at', 'is', null);
  expect(limit).toHaveBeenCalledWith(100);
  expect(remove).toHaveBeenCalledWith(['u1/p1.jpg']);
  expect(upsert).toHaveBeenCalledWith(
    { id: 'p1', user_id: 'u1', meal_id: 'm1', position: 0, deleted_at: now().toISOString() },
    { onConflict: 'id' },
  );
  expect(remove.mock.invocationCallOrder[0]).toBeLessThan(upsert.mock.invocationCallOrder[0]);
  expect(remove).toHaveBeenCalledTimes(1);
});

test('does nothing offline', async () => {
  onlineManager.setOnline(false);
  await start();
  expect(limit).not.toHaveBeenCalled();
});

test('waits until no write is pending', async () => {
  const made = setup();
  let release!: () => void;
  upsert.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve({ error: null }))));
  const cache = made.client.getMutationCache();
  void cache.build(made.client, { mutationKey: ['write'] }).execute({ table: 'food_meals', row: { id: 'm1' } });
  await renderHook(() => usePhotoCleanup({ now }), { wrapper: made.wrapper });
  await settle();
  expect(limit).not.toHaveBeenCalled();
  await act(async () => release());
  await settle();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('a failed removal leaves the rows unmarked and is tried again next time', async () => {
  remove.mockResolvedValueOnce({ data: null, error: { message: 'down', status: 503 } });
  await start();
  expect(upsert).not.toHaveBeenCalled();
  await act(async () => onlineManager.setOnline(false));
  await act(async () => onlineManager.setOnline(true));
  await settle();
  expect(remove).toHaveBeenCalledTimes(2);
  expect(upsert).toHaveBeenCalledTimes(1);
});

test('a mark that is refused for good does not make it run in circles', async () => {
  upsert.mockResolvedValue({ error: { message: 'denied', code: '42501' }, status: 403 });
  const made = setup();
  made.client.setMutationDefaults(['write'], { ...made.client.getMutationDefaults(['write']), retry: false });
  await renderHook(() => usePhotoCleanup({ now }), { wrapper: made.wrapper });
  await settle();
  await settle();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('a meal deleted before a sign-out is cleaned up after the next sign-in', async () => {
  remove.mockResolvedValueOnce({ data: null, error: { message: 'lost' } });
  const first = await start();
  await first.unmount();
  mockUser = undefined;
  await start();
  expect(remove).toHaveBeenCalledTimes(1);
  mockUser = 'u1';
  await start();
  expect(upsert).toHaveBeenCalledTimes(1);
});

test('signing out while files are removed marks nothing', async () => {
  let finish!: () => void;
  remove.mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve({ data: [], error: null }))));
  const hook = await start();
  mockUser = undefined;
  await hook.rerender(undefined);
  await act(async () => finish());
  await settle();
  expect(upsert).not.toHaveBeenCalled();
});
