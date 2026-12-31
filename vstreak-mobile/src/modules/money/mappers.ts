import type { WriteRequest } from '@/core/offline/writes';
import type { Budget, Entry, EntryKind, EntrySource } from '@/modules/money/types';

export const ENTRY_COLUMNS = 'id,kind,amount_minor,currency,category,title,local_date,logged_at,source';
export const BUDGET_COLUMNS = 'currency,monthly_minor';

export type EntryRow = {
  id: string;
  kind: EntryKind;
  amount_minor: number;
  currency: string;
  category: string;
  title: string;
  local_date: string;
  logged_at: string;
  source: EntrySource;
};

export type BudgetRow = { currency: string; monthly_minor: number | null };

export const rowToEntry = (r: EntryRow): Entry => ({
  id: r.id,
  kind: r.kind,
  amountMinor: r.amount_minor,
  currency: r.currency,
  category: r.category,
  title: r.title,
  localDate: r.local_date,
  // The database writes "+00:00" and the app "Z"; entries are ordered by this as text.
  loggedAt: new Date(r.logged_at).toISOString(),
  source: r.source,
});

export const rowToBudget = (r: BudgetRow): Budget => ({ currency: r.currency, monthlyMinor: r.monthly_minor });

// Every column is named: Postgres checks the NOT NULL ones even for an update, and a missing `deleted_at` would stay.
export const entryWrite = (entry: Entry, userId: string, deletedAt: string | null): WriteRequest => ({
  table: 'money_entries',
  row: {
    id: entry.id,
    user_id: userId,
    kind: entry.kind,
    amount_minor: entry.amountMinor,
    currency: entry.currency,
    category: entry.category,
    title: entry.title,
    local_date: entry.localDate,
    logged_at: entry.loggedAt,
    source: entry.source,
    deleted_at: deletedAt,
  },
});

export const budgetWrite = (budget: Budget, userId: string): WriteRequest => ({
  table: 'money_budgets',
  row: { user_id: userId, currency: budget.currency, monthly_minor: budget.monthlyMinor },
  onConflict: 'user_id,currency',
});

/** The loaded entries as these writes leave them. */
export function applyEntryWrites(list: Entry[], writes: WriteRequest[]): Entry[] {
  const ids = new Set(writes.map((w) => w.row.id));
  const kept = writes.filter((w) => w.row.deleted_at === null).map((w) => rowToEntry(w.row as EntryRow));
  return [...list.filter((e) => !ids.has(e.id)), ...kept];
}

/** The loaded budgets as these writes leave them. */
export function applyBudgetWrites(list: Budget[], writes: WriteRequest[]): Budget[] {
  const set = writes.map((w) => rowToBudget(w.row as BudgetRow));
  return [...list.filter((b) => !set.some((s) => s.currency === b.currency)), ...set];
}

export const sameEntry = (a: Entry, b: Entry): boolean =>
  JSON.stringify(entryWrite(a, '', null).row) === JSON.stringify(entryWrite(b, '', null).row);
