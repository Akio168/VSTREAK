import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import type { Done, ModuleTools, Prepared } from '@/core/assistant/types';
import type { WriteRequest } from '@/core/offline/writes';
import { moneyAssistant } from '@/modules/money/assistant';
import { entry } from '@/modules/money/fixtures';
import { moneyKeys } from '@/modules/money/keys';
import { flush, setup } from '@/modules/money/testing';
import type { Budget, Entry } from '@/modules/money/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
let mockProfile: { timezone: string; currency?: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

beforeEach(() => {
  // Only the clock: the queue needs its timers. Monday 28 December in Singapore.
  jest.useFakeTimers({
    now: new Date('2026-12-27T20:00:00Z'),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'nextTick'],
  });
  mockProfile = { timezone: 'Asia/Singapore', currency: 'SGD' };
  onlineManager.setOnline(false);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

const lunch = entry('e1', { title: 'Lunch', amountMinor: 550 });

async function start({ entries = [lunch], budgets = [] }: { entries?: Entry[] | null; budgets?: Budget[] | null } = {}) {
  const { client, wrapper } = setup();
  if (entries) client.setQueryData(moneyKeys.entries('u1'), entries);
  if (budgets) client.setQueryData(moneyKeys.budgets('u1'), budgets);
  let module!: ModuleTools;
  const view = await render(
    <moneyAssistant.Tools>
      {(value) => {
        module = value;
        return null;
      }}
    </moneyAssistant.Tools>,
    { wrapper },
  );
  await act(flush);
  return {
    client,
    view,
    module: () => module,
    prepare: (name: string, args: unknown): Prepared => module.tools.find((t) => t.name === name)!.prepare(args),
    entries: () => client.getQueryData<Entry[]>(moneyKeys.entries('u1')),
    budgets: () => client.getQueryData<Budget[]>(moneyKeys.budgets('u1')),
    queued: () => client.getMutationCache().getAll().map((m) => (m.state.variables as WriteRequest).row),
  };
}

const read = (p: Prepared) => (p.kind === 'read' ? p.data : p) as Record<string, unknown>;

async function carryOut(p: Prepared) {
  if (p.kind !== 'run' && p.kind !== 'ask') throw new Error(JSON.stringify(p));
  let done!: Done;
  await act(async () => {
    done = p.run();
    await flush();
  });
  return done;
}

async function undo(done: Done) {
  let result: unknown;
  await act(async () => {
    result = done.ok && done.undo?.();
    await flush();
  });
  return result;
}

test.each([
  ['log_entry', { kind: 'expense', amount: '5.50', category: 'food' }, 'run', false],
  ['edit_entry', { id: 'e1', amount: '6' }, 'ask', false],
  ['delete_entry', { id: 'e1' }, 'ask', true],
  ['set_budget', { amount: '900' }, 'ask', false],
])('%s is of kind %s', async (name, args, kind, destructive) => {
  const { prepare, queued } = await start();
  expect(prepare(name, args)).toMatchObject({ kind, destructive });
  expect(queued()).toEqual([]);
});

test.each([
  ['get_spending_summary', { period: 'month' }],
  ['list_entries', {}],
])('%s only reads', async (name, args) => {
  const { module, prepare } = await start();
  expect(prepare(name, args).kind).toBe('read');
  expect(module().tools).toHaveLength(6);
});

test.each([
  ['log_entry', { kind: 'expense', amount: 5.5, category: 'food' }],
  ['log_entry', { kind: 'expense', amount: '0', category: 'food' }],
  ['log_entry', { kind: 'expense', amount: '-5', category: 'food' }],
  ['log_entry', { kind: 'expense', amount: '5.555', category: 'food' }],
  ['log_entry', { kind: 'expense', amount: '5', category: 'fun' }],
  ['log_entry', { kind: 'expense', amount: '5', category: 'salary' }],
  ['log_entry', { kind: 'expense', amount: '5', category: 'food', date: '2026-12-29' }],
  ['log_entry', { kind: 'expense', amount: '5', category: 'food', date: '2026-02-30' }],
  ['log_entry', { kind: 'expense', amount: '5', category: 'food', source: 'manual' }],
  ['edit_entry', { id: 'none', amount: '5' }],
  ['edit_entry', { id: 'e1' }],
  ['edit_entry', { id: 'e1', amount: '5.5' }],
  ['edit_entry', { id: 'e1', kind: 'income' }],
  ['delete_entry', { id: 'none' }],
  ['delete_entry', {}],
  ['set_budget', { amount: '' }],
  ['set_budget', { amount: null }],
  ['get_spending_summary', { period: 'week' }],
  ['list_entries', { limit: 51 }],
])('%s refuses %j', async (name, args) => {
  const { prepare, queued } = await start();
  expect(prepare(name, args)).toEqual({ kind: 'refused', message: expect.any(String) });
  expect(queued()).toEqual([]);
});

test('an entry is added for today, from the assistant, and can be undone', async () => {
  const { prepare, entries, queued } = await start({ entries: [] });
  const done = await carryOut(prepare('log_entry', { kind: 'expense', amount: '5,50', category: 'food', title: 'Lunch' }));
  expect(done).toMatchObject({
    ok: true,
    card: { title: 'Lunch', detail: 'S$5.50 · Food · Today' },
    data: { amount: '5.50', currency: 'SGD', date: '2026-12-28' },
  });
  expect(queued()[0]).toMatchObject({ user_id: 'u1', source: 'assistant', amount_minor: 550 });
  expect(await undo(done)).toEqual({ ok: true });
  expect(entries()).toEqual([]);
});

test('an edit shows what is stored and what changes, and keeps the source', async () => {
  const { prepare, entries } = await start();
  const asked = prepare('edit_entry', { id: 'e1', amount: '6', date: '2026-12-27' });
  expect(asked).toMatchObject({ card: { title: 'Lunch', detail: 'S$5.50 → S$6 · Food · Today → Yesterday' } });
  const done = await carryOut(asked);
  expect(entries()).toEqual([{ ...lunch, amountMinor: 600, localDate: '2026-12-27' }]);
  expect(await undo(done)).toEqual({ ok: true });
  expect(entries()).toEqual([lunch]);
});

test("an edited amount is in the entry's own currency", async () => {
  const { prepare, entries } = await start({ entries: [entry('e1', { currency: 'JPY' })] });
  expect(prepare('edit_entry', { id: 'e1', amount: '5.50' }).kind).toBe('refused');
  await carryOut(prepare('edit_entry', { id: 'e1', amount: '800' }));
  expect(entries()).toEqual([entry('e1', { currency: 'JPY', amountMinor: 800 })]);
});

test('a deleted entry comes back with Undo, also after the tools are gone', async () => {
  const { prepare, entries, view } = await start();
  const done = await carryOut(prepare('delete_entry', { id: 'e1' }));
  expect(entries()).toEqual([]);
  await view.unmount();
  expect(await undo(done)).toEqual({ ok: true });
  expect(entries()).toEqual([lunch]);
});

test('the budget is set, removed and put back', async () => {
  const { prepare, budgets } = await start({ budgets: [{ currency: 'SGD', monthlyMinor: 90000 }] });
  const asked = prepare('set_budget', { amount: '1000' });
  expect(asked).toMatchObject({ card: { title: 'Monthly budget', detail: 'S$900 → S$1,000' } });
  const done = await carryOut(asked);
  expect(await undo(done)).toEqual({ ok: true });
  expect(budgets()).toEqual([{ currency: 'SGD', monthlyMinor: 90000 }]);
  const removal = prepare('set_budget', { amount: null });
  expect(removal).toMatchObject({ destructive: true, card: { detail: 'S$900 → No budget' } });
  await carryOut(removal);
  expect(budgets()).toEqual([{ currency: 'SGD', monthlyMinor: null }]);
});

test('a confirm after the thing has changed does nothing', async () => {
  const { client, prepare, queued } = await start();
  const asked = [
    prepare('edit_entry', { id: 'e1', amount: '6' }),
    prepare('delete_entry', { id: 'e1' }),
    prepare('set_budget', { amount: '5' }),
  ];
  await act(async () => {
    client.setQueryData(moneyKeys.entries('u1'), [{ ...lunch, title: 'Dinner' }]);
    client.setQueryData(moneyKeys.budgets('u1'), [{ currency: 'SGD', monthlyMinor: 1 }]);
  });
  for (const p of asked) expect(await carryOut(p)).toEqual({ ok: false, message: expect.stringContaining('changed') });
  expect(queued()).toEqual([]);
});

test('a second call sees the first, before the next render', async () => {
  const { prepare } = await start({ entries: [] });
  const adding = prepare('log_entry', { kind: 'income', amount: '10', category: 'allowance' });
  await act(async () => {
    if (adding.kind === 'run') adding.run();
    expect(read(prepare('list_entries', {}))).toMatchObject({ found: 1 });
    await flush();
  });
});

test('the summary is written as money', async () => {
  const { prepare } = await start({ budgets: [{ currency: 'SGD', monthlyMinor: 500 }] });
  expect(read(prepare('get_spending_summary', { period: 'month' }))).toMatchObject({
    spent: 'S$5.50',
    monthlyBudget: 'S$5',
    left: '-S$0.50',
    categories: [{ category: 'food', spent: 'S$5.50' }],
  });
});

test('a list has at most 50 rows and says how many there are; entries from before the loaded months are left out', async () => {
  const many = Array.from({ length: 60 }, (_, i) => entry(`m${i}`));
  const { prepare } = await start({ entries: [...many, entry('old', { localDate: '2025-12-31' })] });
  const all = read(prepare('list_entries', {}));
  expect(all).toMatchObject({ found: 60 });
  expect(all.entries).toHaveLength(50);
  expect(prepare('delete_entry', { id: 'old' }).kind).toBe('refused');
});

test('ready only when the profile, the entries and the budgets have loaded', async () => {
  expect((await start()).module().ready).toBe(true);
  const noEntries = await start({ entries: null });
  expect(noEntries.module()).toMatchObject({ ready: false });
  expect(noEntries.prepare('list_entries', {}).kind).toBe('refused');
  expect((await start({ budgets: null })).module().ready).toBe(false);
  mockProfile = undefined;
  expect((await start()).module().ready).toBe(false);
});

test('while it is not connected it offers the form', () => {
  expect(moneyAssistant.start).toMatchObject({ label: 'Add an entry', route: '/money/add' });
});
