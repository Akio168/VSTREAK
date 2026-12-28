import { act, renderHook } from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { clearPendingUploads, pendingUploadUri, stageUpload } from '@/core/offline/files';
import * as files from '@/core/offline/files';
import { foodKeys } from '@/modules/food/keys';
import { useMealActions } from '@/modules/food/hooks/useMealActions';
import { copyOf } from '@/modules/food/suggest';
import { flush, item, meal, setup } from '@/modules/food/testing';
import type { Meal } from '@/modules/food/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn(), storage: { from: jest.fn() } } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'Asia/Kolkata' } }) }));
jest.mock('@/modules/food/config', () => ({ ...jest.requireActual('@/modules/food/config') }));

const now = () => new Date('2026-12-21T20:00:00Z');

function photo(id: string) {
  const file = new File(Paths.cache, `${id}.jpg`);
  file.create({ overwrite: true });
  return { id, uri: file.uri };
}
const exists = (p: { uri: string }) => new File(p.uri).exists;

beforeEach(() => {
  mockUser = 'u1';
  clearPendingUploads();
  onlineManager.setOnline(false);
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

async function start(cache: Meal[] | null = []) {
  const made = setup();
  if (cache) made.client.setQueryData(foodKeys.meals('u1'), cache);
  const { result } = await renderHook(() => useMealActions({ now }), { wrapper: made.wrapper });
  return { ...made, actions: () => result.current };
}

/** The queued writes, in order: `table` for a row, the local name for a file. */
const queued = (client: QueryClient) =>
  client
    .getMutationCache()
    .getAll()
    .map((m) => m.state.variables as { table?: string; row?: Record<string, unknown>; localName?: string; path?: string });
const names = (client: QueryClient) => queued(client).map((v) => v.table ?? v.localName);
const cached = (client: QueryClient) => client.getQueryData<Meal[]>(foodKeys.meals('u1'));

async function add(actions: ReturnType<typeof useMealActions>, photos: { id: string; uri: string }[] = []) {
  let outcome!: Awaited<ReturnType<typeof actions.addMeal>>;
  await act(async () => {
    outcome = await actions.addMeal({ note: ' oil ', items: [item('i1'), item('i2')], photos });
    await flush();
  });
  return outcome;
}

test('a meal saved offline waits as meal then foods, and shows at once', async () => {
  const { client, actions } = await start();
  const outcome = await add(actions());
  expect(outcome).toMatchObject({ ok: true, meal: { note: 'oil', localDate: '2026-12-22', eatenAt: '2026-12-21T20:00:00.000Z' } });
  expect(names(client)).toEqual(['food_meals', 'food_items', 'food_items']);
  expect(queued(client).map((v) => v.row?.user_id)).toEqual(['u1', 'u1', 'u1']);
  expect(cached(client)).toEqual([outcome.ok && outcome.meal]);
});

test('does not invent a list that has not loaded', async () => {
  const { client, actions } = await start(null);
  await add(actions());
  expect(cached(client)).toBeUndefined();
});

test('photos are staged, then the rows written, then one upload each, and the prepared copies deleted', async () => {
  const { client, actions } = await start();
  const photos = [photo('p1'), photo('p2')];
  await add(actions(), photos);
  expect(names(client)).toEqual(['food_meals', 'food_items', 'food_items', 'food_photos', 'food_photos', 'p1.jpg', 'p2.jpg']);
  expect(queued(client)[3].row).toEqual({ id: 'p1', user_id: 'u1', meal_id: cached(client)![0].id, position: 0 });
  expect(queued(client)[5]).toEqual({ bucket: 'food-photos', path: 'u1/p1.jpg', localName: 'p1.jpg' });
  expect(pendingUploadUri('p1.jpg')).not.toBeNull();
  expect(photos.map(exists)).toEqual([false, false]);
});

test('a photo that cannot be staged is left out, and the meal is saved', async () => {
  const { client, actions } = await start();
  const stage = files.stageUpload;
  jest.spyOn(files, 'stageUpload').mockImplementation(async (uri, name) => {
    if (name === 'p1.jpg') throw new Error('no space');
    await stage(uri, name);
  });
  const photos = [photo('p1'), photo('p2')];
  const outcome = await add(actions(), photos);
  expect(outcome.ok && outcome.meal.photos).toEqual([{ id: 'p2' }]);
  expect(names(client)).toEqual(['food_meals', 'food_items', 'food_items', 'food_photos', 'p2.jpg']);
  expect(photos.map(exists)).toEqual([false, false]);
});

test('without keeping photos there are no photo rows, copies or uploads', async () => {
  jest.replaceProperty(jest.requireMock('@/modules/food/config'), 'KEEP_PHOTOS', false);
  const { client, actions } = await start();
  const photos = [photo('p1')];
  await add(actions(), photos);
  expect(names(client)).toEqual(['food_meals', 'food_items', 'food_items']);
  expect(pendingUploadUri('p1.jpg')).toBeNull();
  expect(exists(photos[0])).toBe(false);
});

test('signed out, nothing is saved and the photos stay', async () => {
  mockUser = undefined;
  const { client, actions } = await start(null);
  const photos = [photo('p1')];
  const outcome = await add(actions(), photos);
  expect(outcome).toEqual({ ok: false, message: 'You are signed out. Sign in again to save your meal.' });
  expect(names(client)).toEqual([]);
  expect(exists(photos[0])).toBe(true);
});

test('editing writes the note and foods, and marks removed foods', async () => {
  const before = meal('m1', { items: [item('a'), item('b')] });
  const { client, actions } = await start([before]);
  await act(async () => {
    actions().editMeal(before, { note: ' new ', items: [item('a', { kcal: 5 })] });
    await flush();
  });
  expect(queued(client).map((v) => [v.table, v.row?.id, v.row?.user_id])).toEqual([
    ['food_meals', 'm1', 'u1'],
    ['food_items', 'a', 'u1'],
    ['food_items', 'b', 'u1'],
  ]);
  expect(queued(client)[2].row?.deleted_at).toBe(now().toISOString());
  expect(cached(client)).toEqual([{ ...before, note: 'new', items: [item('a', { kcal: 5 })] }]);
});

test('deleting soft-deletes the meal and discards uploads that still wait', async () => {
  const source = photo('p1');
  await stageUpload(source.uri, 'p1.jpg');
  const gone = meal('m1', { photos: [{ id: 'p1' }] });
  const { client, actions } = await start([gone, meal('m2')]);
  await act(async () => {
    actions().deleteMeal(gone);
    await flush();
  });
  expect(names(client)).toEqual(['food_meals']);
  expect(queued(client)[0].row).toMatchObject({ id: 'm1', user_id: 'u1', deleted_at: now().toISOString() });
  expect(cached(client)?.map((m) => m.id)).toEqual(['m2']);
  expect(pendingUploadUri('p1.jpg')).toBeNull();
});

test('logging a past meal again and undoing it offline queues in order and leaves the original', async () => {
  const source = meal('old', { items: [item('a')] });
  const { client, actions } = await start([source]);
  let result!: Awaited<ReturnType<ReturnType<typeof actions>['addMeal']>>;
  await act(async () => {
    result = await actions().addMeal(copyOf(source));
    if (result.ok) actions().deleteMeal(result.meal);
    await flush();
  });
  expect(names(client)).toEqual(['food_meals', 'food_items', 'food_meals']);
  expect(queued(client)[1].row?.id).not.toBe('a');
  expect(queued(client)[2].row?.deleted_at).toBe('2026-12-21T20:00:00.000Z');
  expect(cached(client)).toEqual([source]);
});
