import type { ActionResult } from '@/core/actions';
import type { WriteRequest } from '@/core/offline/writes';
import { MAX_MINOR } from '@/core/money/amount';
import { deleteEntry, editEntry, logEntry, setBudget, type ActionContext } from '@/modules/money/api';
import { rowToBudget, rowToEntry } from '@/modules/money/mappers';
import { entry } from '@/modules/money/fixtures';

// 00:30 on 28 December in Singapore.
const ctx: ActionContext = {
  userId: 'u1',
  now: new Date('2026-12-27T16:30:00Z'),
  timeZone: 'Asia/Singapore',
  currency: 'SGD',
  source: 'manual',
  newId: () => 'new',
};
const input = { kind: 'expense', amountMinor: 1250, category: 'food' } as const;

function ok<T>(result: ActionResult<T>) {
  if (!result.ok) throw new Error(result.message);
  return result;
}
const message = (result: ActionResult<unknown>) => (result.ok ? null : result.message);

type Table = Map<string, Record<string, unknown>>;
/** What the upserts leave behind: a column that is not named keeps its value. */
function apply(table: Table, writes: WriteRequest[]): Table {
  const next = new Map(table);
  for (const { row, onConflict } of writes) {
    const key = (onConflict ?? 'id').split(',').map((column) => String(row[column])).join();
    next.set(key, { ...next.get(key), ...row });
  }
  return next;
}
const live = (table: Table) => [...table.values()].filter((row) => !row.deleted_at);

describe('logEntry', () => {
  test('builds the entry, on the day it is in the time zone', () => {
    const { value, writes } = ok(logEntry(input, ctx));
    expect(value).toEqual(
      entry('new', { amountMinor: 1250, localDate: '2026-12-28', loggedAt: '2026-12-27T16:30:00.000Z' }),
    );
    expect(writes).toEqual([
      {
        table: 'money_entries',
        row: {
          id: 'new',
          user_id: 'u1',
          kind: 'expense',
          amount_minor: 1250,
          currency: 'SGD',
          category: 'food',
          title: '',
          local_date: '2026-12-28',
          logged_at: '2026-12-27T16:30:00.000Z',
          source: 'manual',
          deleted_at: null,
        },
      },
    ]);
  });

  test('takes a given id, date, title, currency and source', () => {
    const { value } = ok(
      logEntry({ ...input, id: 'm1', localDate: '2026-01-01', title: '  Kopi  ' }, { ...ctx, currency: 'MYR', source: 'assistant' }),
    );
    expect(value).toMatchObject({ id: 'm1', localDate: '2026-01-01', title: 'Kopi', currency: 'MYR', source: 'assistant' });
  });

  test('cuts a title to 80 characters without splitting one', () => {
    const { value } = ok(logEntry({ ...input, title: `${'a'.repeat(79)}\u{1F35C}b` }, ctx));
    expect(value.title).toBe(`${'a'.repeat(79)}\u{1F35C}`);
  });

  test.each([0, -1, 1.5, MAX_MINOR + 1, NaN])('refuses the amount %d', (amountMinor) => {
    expect(message(logEntry({ ...input, amountMinor }, ctx))).toBe('Enter an amount above zero and no more than S$9,999,999,999.99.');
  });

  test.each(['2026-12-29', '2025-12-31', '2026-02-30', 'today'])('refuses the date %s', (localDate) => {
    expect(message(logEntry({ ...input, localDate }, ctx))).toBe('Choose a date from 1 January 2026 to today.');
  });

  test('refuses a category the kind does not have', () => {
    expect(message(logEntry({ ...input, category: 'rockets' }, ctx))).toBe('Choose a category.');
    expect(message(logEntry({ ...input, category: 'salary' }, ctx))).toBe('Choose a category.');
    expect(logEntry({ ...input, kind: 'income', category: 'salary' }, ctx).ok).toBe(true);
  });

  test('its undo leaves no live entry', () => {
    const action = ok(logEntry(input, ctx));
    const after = apply(apply(new Map(), action.writes), action.undo);
    expect(live(after)).toEqual([]);
    expect(after.get('new')).toMatchObject({ user_id: 'u1', deleted_at: ctx.now.toISOString() });
  });
});

describe('editEntry and deleteEntry', () => {
  const before = entry('e1', { currency: 'MYR', source: 'meal', title: 'Rice', loggedAt: '2026-12-01T00:00:00.000Z' });
  const stored = apply(new Map(), ok(deleteEntry(before, ctx)).undo);

  test('an edit keeps the id, currency, source and time entered, and can be undone', () => {
    const action = ok(editEntry(before, { amountMinor: 700, title: 'Noodles', category: 'bills' }, ctx));
    expect(action.value).toEqual({ ...before, amountMinor: 700, title: 'Noodles', category: 'bills' });
    const after = apply(stored, action.writes);
    expect(after.get('e1')).toMatchObject({ user_id: 'u1', amount_minor: 700, currency: 'MYR', source: 'meal', deleted_at: null });
    expect(apply(after, action.undo)).toEqual(stored);
  });

  test('a delete marks the entry, and can be undone', () => {
    const action = ok(deleteEntry(before, ctx));
    const after = apply(stored, action.writes);
    expect(after.get('e1')).toMatchObject({ user_id: 'u1', deleted_at: ctx.now.toISOString() });
    expect(apply(after, action.undo)).toEqual(stored);
  });

  test('an old date or unknown category that is not changed does not block a correction', () => {
    const old = entry('e2', { localDate: '2025-01-01', category: 'rockets' });
    expect(editEntry(old, { amountMinor: 1 }, ctx).ok).toBe(true);
    expect(editEntry(old, { amountMinor: 1, category: 'rockets', localDate: '2025-01-01' }, ctx).ok).toBe(true);
  });

  test('what an edit changes is checked', () => {
    expect(message(editEntry(before, { amountMinor: 0 }, ctx))).toContain('Enter an amount');
    expect(message(editEntry(before, { localDate: '2027-01-01' }, ctx))).toContain('Choose a date');
    expect(message(editEntry(before, { kind: 'income' }, ctx))).toBe('Choose a category.');
    expect(editEntry(before, { kind: 'income', category: 'allowance' }, ctx).ok).toBe(true);
  });
});

describe('setBudget', () => {
  const key = 'u1,SGD';

  test('writes one row per currency and undoes to what was there', () => {
    const first = ok(setBudget(null, 90000, ctx));
    expect(first.value).toEqual({ currency: 'SGD', monthlyMinor: 90000 });
    expect(first.writes).toEqual([
      { table: 'money_budgets', row: { user_id: 'u1', currency: 'SGD', monthly_minor: 90000 }, onConflict: 'user_id,currency' },
    ]);
    const set = apply(new Map(), first.writes);
    expect(apply(set, first.undo).get(key)).toMatchObject({ monthly_minor: null });

    const removal = ok(setBudget(first.value, null, ctx));
    expect(apply(set, removal.writes).get(key)).toMatchObject({ monthly_minor: null });
    expect(apply(apply(set, removal.writes), removal.undo)).toEqual(set);
  });

  test.each([0, -5, 0.5, MAX_MINOR + 1])('refuses %d', (monthlyMinor) => {
    expect(message(setBudget(null, monthlyMinor, ctx))).toContain('Enter an amount');
  });
});

describe('rows', () => {
  test('are read with the time written one way, so that it sorts as text', () => {
    const row = {
      id: 'e1',
      kind: 'expense',
      amount_minor: 500,
      currency: 'SGD',
      category: 'food',
      title: '',
      local_date: '2026-12-28',
      logged_at: '2026-12-28T12:00:00+08:00',
      source: 'manual',
    } as const;
    expect(rowToEntry(row)).toEqual(entry('e1'));
    expect(rowToBudget({ currency: 'SGD', monthly_minor: null })).toEqual({ currency: 'SGD', monthlyMinor: null });
  });
});
