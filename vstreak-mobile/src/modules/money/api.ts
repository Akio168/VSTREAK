// The functions the screens and, later, the assistant both use: no React and no network.
import { addDays, addMonths, fullDate, localDateString, monthOf, monthRange } from '@/core/dates';
import { MAX_MINOR, formatMoney } from '@/core/money/amount';
import type { WriteRequest } from '@/core/offline/writes';
import { hasCategory } from '@/modules/money/categories';
import { budgetWrite, entryWrite } from '@/modules/money/mappers';
import type { Budget, Entry, EntryKind, EntrySource } from '@/modules/money/types';

export { getSpendingSummary, listEntries, type EntryFilter } from '@/modules/money/summary';

const MAX_TITLE = 80;
/** The months that are loaded, this one included. An entry from before them could not be seen again. */
export const MONTHS_KEPT = 12;

export type ActionContext = {
  userId: string;
  now: Date;
  timeZone: string;
  currency: string;
  source: EntrySource;
  newId: () => string;
};

export type ActionResult<T> = { ok: true; value: T; writes: WriteRequest[]; undo: WriteRequest[] } | { ok: false; message: string };

export type EntryInput = { id?: string; kind: EntryKind; amountMinor: number; category: string; title?: string; localDate?: string };
export type EntryChanges = Partial<Pick<Entry, 'kind' | 'amountMinor' | 'category' | 'title' | 'localDate'>>;

/** The first day of the loaded months. */
export const firstLoadedDay = (today: string): string => monthRange(addMonths(monthOf(today), 1 - MONTHS_KEPT)).start;

const refused = (message: string) => ({ ok: false, message }) as const;

const isAmount = (minor: number) => Number.isInteger(minor) && minor > 0 && minor <= MAX_MINOR;
const amountProblem = (currency: string) => `Enter an amount above zero and no more than ${formatMoney(MAX_MINOR, currency)}.`;

function dateProblem(localDate: string, ctx: ActionContext): string | null {
  const today = localDateString(ctx.now, ctx.timeZone);
  const first = firstLoadedDay(today);
  // Adding no days turns 30 February into a day of March.
  const real = /^\d{4}-\d{2}-\d{2}$/.test(localDate) && addDays(localDate, 0) === localDate;
  return real && localDate >= first && localDate <= today ? null : `Choose a date from ${fullDate(first)} to today.`;
}

// By code point, so that a character is never cut in half.
const cleanTitle = (title: string) => Array.from(title.trim()).slice(0, MAX_TITLE).join('');

export function logEntry(input: EntryInput, ctx: ActionContext): ActionResult<Entry> {
  if (!isAmount(input.amountMinor)) return refused(amountProblem(ctx.currency));
  if (!hasCategory(input.kind, input.category)) return refused('Choose a category.');
  const localDate = input.localDate ?? localDateString(ctx.now, ctx.timeZone);
  const problem = dateProblem(localDate, ctx);
  if (problem) return refused(problem);
  const entry: Entry = {
    id: input.id ?? ctx.newId(),
    kind: input.kind,
    amountMinor: input.amountMinor,
    currency: ctx.currency,
    category: input.category,
    title: cleanTitle(input.title ?? ''),
    localDate,
    loggedAt: ctx.now.toISOString(),
    source: ctx.source,
  };
  return {
    ok: true,
    value: entry,
    writes: [entryWrite(entry, ctx.userId, null)],
    undo: [entryWrite(entry, ctx.userId, ctx.now.toISOString())],
  };
}

/** Only what changes is checked, so an old date or a category the app no longer has does not block a correction. */
export function editEntry(before: Entry, changes: EntryChanges, ctx: ActionContext): ActionResult<Entry> {
  const after: Entry = {
    ...before,
    kind: changes.kind ?? before.kind,
    amountMinor: changes.amountMinor ?? before.amountMinor,
    category: changes.category ?? before.category,
    title: changes.title === undefined ? before.title : cleanTitle(changes.title),
    localDate: changes.localDate ?? before.localDate,
  };
  if (!isAmount(after.amountMinor)) return refused(amountProblem(after.currency));
  const recategorised = after.kind !== before.kind || after.category !== before.category;
  if (recategorised && !hasCategory(after.kind, after.category)) return refused('Choose a category.');
  const problem = after.localDate === before.localDate ? null : dateProblem(after.localDate, ctx);
  if (problem) return refused(problem);
  return {
    ok: true,
    value: after,
    writes: [entryWrite(after, ctx.userId, null)],
    undo: [entryWrite(before, ctx.userId, null)],
  };
}

export function deleteEntry(entry: Entry, ctx: ActionContext): ActionResult<Entry> {
  return {
    ok: true,
    value: entry,
    writes: [entryWrite(entry, ctx.userId, ctx.now.toISOString())],
    undo: [entryWrite(entry, ctx.userId, null)],
  };
}

/** The budget of the current currency. `before` is that currency's budget as it is now, null if it never had one. */
export function setBudget(before: Budget | null, monthlyMinor: number | null, ctx: ActionContext): ActionResult<Budget> {
  if (monthlyMinor !== null && !isAmount(monthlyMinor)) return refused(amountProblem(ctx.currency));
  const after: Budget = { currency: ctx.currency, monthlyMinor };
  return {
    ok: true,
    value: after,
    writes: [budgetWrite(after, ctx.userId)],
    undo: [budgetWrite({ currency: ctx.currency, monthlyMinor: before?.monthlyMinor ?? null }, ctx.userId)],
  };
}
