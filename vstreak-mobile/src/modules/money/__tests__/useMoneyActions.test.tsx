import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';
import { entry } from '@/modules/money/fixtures';
import { useEntries } from '@/modules/money/hooks/useEntries';
import { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { moneyKeys } from '@/modules/money/keys';
import { flush, setup } from '@/modules/money/testing';
import type { Budget, Entry } from '@/modules/money/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
let mockProfile: { timezone: string; currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const now = () => new Date('2026-12-27T20:00:00Z');
const input = { kind: 'expense', amountMinor: 1250, category: 'food' } as const;

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  mockProfile = { timezone: 'Asia/Singapore' };
  onlineManager.setOnline(false);
});
afterEach(() => onlineManager.setOnline(true));

async function start(cache: { entries?: Entry[]; budgets?: Budget[] } = { entries: [], budgets: [] }) {
  const made = setup();
  if (cache.entries) made.client.setQueryData(moneyKeys.entries('u1'), cache.entries);
  if (cache.budgets) made.client.setQueryData(moneyKeys.budgets('u1'), cache.budgets);
  const { result } = await renderHook(() => useMoneyActions({ now }), { wrapper: made.wrapper });
  return { ...made, actions: () => result.current };
}

const queued = (client: QueryClient) =>
  client
    .getMutationCache()
    .getAll()
    .map((m) => m.state.variables as { table: string; row: Record<string, unknown>; onConflict?: string });
const cached = (client: QueryClient) => client.getQueryData<Entry[]>(moneyKeys.entries('u1'));

async function run<T>(action: () => T): Promise<T> {
  let value!: T;
  await act(async () => {
    value = action();
    await flush();
  });
  return value;
}

test('an entry added offline shows at once and waits, with its owner', async () => {
  const { client, actions } = await start();
  const result = await run(() => actions().addEntry(input));
  expect(result).toMatchObject({ ok: true, value: { currency: 'SGD', source: 'manual', localDate: '2026-12-28' } });
  expect(cached(client)).toEqual([result.ok && result.value]);
  expect(queued(client)).toEqual([expect.objectContaining({ table: 'money_entries' })]);
  expect(queued(client)[0].row).toMatchObject({ user_id: 'u1', deleted_at: null });
});

test("a new entry takes the profile's currency", async () => {
  mockProfile = { timezone: 'UTC', currency: 'JPY' };
  const { actions } = await start();
  expect(await run(() => actions().addEntry(input))).toMatchObject({ value: { currency: 'JPY', localDate: '2026-12-27' } });
});

test('adding the same id again replaces the row in the list', async () => {
  const { client, actions } = await start();
  await run(() => actions().addEntry({ ...input, id: 'm1' }));
  await run(() => actions().addEntry({ ...input, id: 'm1', amountMinor: 700 }));
  expect(cached(client)?.map((e) => e.amountMinor)).toEqual([700]);
});

test('editing and deleting change a loaded list', async () => {
  const one = entry('e1');
  const { client, actions } = await start({ entries: [one, entry('e2')] });
  await run(() => actions().editEntry(one, { amountMinor: 900 }));
  expect(cached(client)?.find((e) => e.id === 'e1')?.amountMinor).toBe(900);
  await run(() => actions().deleteEntry(one));
  expect(cached(client)?.map((e) => e.id)).toEqual(['e2']);
  expect(queued(client)[1].row).toMatchObject({ id: 'e1', user_id: 'u1', deleted_at: now().toISOString() });
});

test('an edit before the list has loaded is queued, and no list is made up', async () => {
  const { client, actions } = await start({});
  expect(await run(() => actions().editEntry(entry('e1'), { title: 'Kopi' }))).toMatchObject({ ok: true });
  expect(queued(client)[0].row).toMatchObject({ id: 'e1', title: 'Kopi' });
  expect(cached(client)).toBeUndefined();
});

test('a first load that is under way when an entry is saved is asked for again', async () => {
  onlineManager.setOnline(true);
  let finishFirst!: (page: { data: unknown[]; error: null }) => void;
  const saved: Record<string, unknown>[] = [];
  const range = jest
    .fn()
    .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
    .mockImplementation(async () => ({ data: saved, error: null }));
  const query = { select: () => query, is: () => query, gte: () => query, order: () => query, range };
  const upsert = async (row: Record<string, unknown>) => {
    saved.push(row);
    return { error: null, status: 201 };
  };
  (supabase.from as jest.Mock).mockReturnValue({ ...query, upsert });
  const { wrapper } = setup();
  const { result } = await renderHook(() => ({ list: useEntries({ now }), actions: useMoneyActions({ now }) }), { wrapper });
  await run(() => result.current.actions.addEntry(input));
  // The first answer was read before the row was there.
  await run(() => finishFirst({ data: [], error: null }));
  await waitFor(() => expect(result.current.list.data).toHaveLength(1));
});

test('a budget is set for the current currency and changes a loaded list', async () => {
  const usd = { currency: 'USD', monthlyMinor: 5 };
  const { client, actions } = await start({ budgets: [usd, { currency: 'SGD', monthlyMinor: 100 }] });
  const result = await run(() => actions().setBudget(90000));
  expect(result.ok && result.undo[0].row).toEqual({ user_id: 'u1', currency: 'SGD', monthly_minor: 100 });
  expect(queued(client)).toEqual([
    { table: 'money_budgets', row: { user_id: 'u1', currency: 'SGD', monthly_minor: 90000 }, onConflict: 'user_id,currency' },
  ]);
  expect(client.getQueryData(moneyKeys.budgets('u1'))).toEqual([usd, { currency: 'SGD', monthlyMinor: 90000 }]);
});

test('a budget is not changed before the budgets have loaded, because its undo would remove the real one', async () => {
  const { client, actions } = await start({ entries: [] });
  expect(await run(() => actions().setBudget(1))).toEqual({
    ok: false,
    message: 'Your budget is still loading. Try again in a moment.',
  });
  expect(queued(client)).toEqual([]);
});

test('nothing new is saved before the profile, and so the currency, is known', async () => {
  mockProfile = undefined;
  const { client, actions } = await start();
  const message = 'Your settings are still loading. Try again in a moment.';
  expect(await run(() => actions().addEntry(input))).toEqual({ ok: false, message });
  expect(await run(() => actions().setBudget(1))).toEqual({ ok: false, message });
  expect(queued(client)).toEqual([]);
});

test('a refused entry writes nothing', async () => {
  const { client, actions } = await start();
  expect(await run(() => actions().addEntry({ ...input, amountMinor: 0 }))).toMatchObject({ ok: false });
  expect(queued(client)).toEqual([]);
  expect(cached(client)).toEqual([]);
});

test('signed out, every action is refused and nothing is queued', async () => {
  mockUser = undefined;
  const { client, actions } = await start({});
  const refused = { ok: false, message: 'You are signed out. Sign in again to save.' };
  const results = await run(() => [
    actions().addEntry(input),
    actions().editEntry(entry('e1'), { amountMinor: 1 }),
    actions().deleteEntry(entry('e1')),
    actions().setBudget(1),
  ]);
  expect(results).toEqual([refused, refused, refused, refused]);
  expect(queued(client)).toEqual([]);
});

test('undo puts each change back in the list and queues it', async () => {
  const one = entry('e1');
  const { client, actions } = await start({ entries: [one], budgets: [{ currency: 'SGD', monthlyMinor: 100 }] });
  const added = await run(() => actions().addEntry(input));
  expect(await run(() => actions().undo(added))).toMatchObject({ ok: true });
  expect(cached(client)).toEqual([one]);
  expect(queued(client).at(-1)!.row).toMatchObject({ deleted_at: now().toISOString() });

  const edited = await run(() => actions().editEntry(one, { amountMinor: 900 }));
  await run(() => actions().undo(edited));
  expect(cached(client)).toEqual([one]);

  const deleted = await run(() => actions().deleteEntry(one));
  await run(() => actions().undo(deleted));
  expect(cached(client)).toEqual([one]);
  expect(queued(client).at(-1)!.row).toMatchObject({ id: 'e1', user_id: 'u1', deleted_at: null });

  const budget = await run(() => actions().setBudget(null));
  await run(() => actions().undo(budget));
  expect(client.getQueryData(moneyKeys.budgets('u1'))).toEqual([{ currency: 'SGD', monthlyMinor: 100 }]);
});

test('undo is refused once the thing has changed again, or was undone already', async () => {
  const one = entry('e1');
  const { client, actions } = await start({ entries: [one], budgets: [] });
  const message = 'Something has changed since, so this can no longer be undone.';
  const first = await run(() => actions().editEntry(one, { amountMinor: 900 }));
  const second = await run(() => actions().editEntry({ ...one, amountMinor: 900 }, { title: 'Kopi' }));
  const waiting = queued(client).length;
  expect(await run(() => actions().undo(first))).toEqual({ ok: false, message });
  expect(queued(client)).toHaveLength(waiting);
  expect(await run(() => actions().undo(second))).toMatchObject({ ok: true });
  expect(await run(() => actions().undo(second))).toEqual({ ok: false, message });

  const budget = await run(() => actions().setBudget(100));
  await run(() => actions().setBudget(200));
  expect(await run(() => actions().undo(budget))).toEqual({ ok: false, message });
});

test("another user's change is not undone", async () => {
  const { client, wrapper, actions } = await start();
  const added = await run(() => actions().addEntry(input));
  mockUser = 'u2';
  const other = await renderHook(() => useMoneyActions({ now }), { wrapper });
  const waiting = queued(client).length;
  expect(await run(() => other.result.current.undo(added))).toMatchObject({ ok: false });
  expect(queued(client)).toHaveLength(waiting);
});
