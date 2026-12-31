// What the assistant can do with money. Each tool works from what is loaded when it is called.
import { defineTool, MAX_ROWS, refuse } from '@/core/assistant/tool';
import type { Card, Done, ModuleTool, Undo } from '@/core/assistant/types';
import type { ActionResult } from '@/core/actions';
import { localDateString } from '@/core/dates';
import { amountText, formatMoney, readAmount } from '@/core/money/amount';
import { typedAmountProblem } from '@/core/money/amountProblem';
import { currencyOf } from '@/core/money/currencies';
import {
  deleteEntry,
  editEntry,
  getSpendingSummary,
  listEntries,
  logEntry,
  setBudget,
  type ActionContext,
  type EntryChanges,
  type EntryFilter,
} from '@/modules/money/api';
import { CATEGORIES, categoryOf } from '@/modules/money/categories';
import { entryAmount, entryDay, entryIcon, entryName } from '@/modules/money/components/EntryRow';
import type { useMoneyActions } from '@/modules/money/hooks/useMoneyActions';
import { sameEntry } from '@/modules/money/mappers';
import type { Budget, Entry, EntryKind, Period, SpendingSummary } from '@/modules/money/types';
import { icons } from '@/ui/Icon';

export type MoneySource = {
  /** Undefined while they are not loaded. */
  entries: () => Entry[] | undefined;
  budgets: () => Budget[] | undefined;
  /** For trying an action before it is done. */
  context: () => ActionContext;
  actions: ReturnType<typeof useMoneyActions>;
};

const LOADING = 'The entries are still loading. Try again in a moment.';
const GONE = 'There is no entry with that id.';
const CHANGED = 'This has changed since it was shown. Nothing was done.';
const NO_CHANGE = 'That changes nothing.';

const KINDS = ['expense', 'income'] as const;
const idsOf = (kind: EntryKind) => CATEGORIES[kind].map((c) => c.id);
const kindArg = { type: 'string', enum: KINDS } as const;
const categoryArg = {
  type: 'string',
  enum: [...new Set([...idsOf('expense'), ...idsOf('income')])],
  description: `For an expense: ${idsOf('expense').join(', ')}. For income: ${idsOf('income').join(', ')}.`,
} as const;
const amountArg = { type: 'string', description: 'A positive amount without a currency symbol, for example "5.50".' } as const;
const dateArg = { type: 'string', format: 'date' } as const;
const idArg = { type: 'string', description: 'The id from list_entries.' } as const;

/**
 * Read as the entry form reads it, except that one point is always the decimal point: nobody sees "S$5,555" on a button
 * before "5.555" is saved.
 */
function amountOf(text: string, currency: string): { minor: number } | { problem: string } {
  const { digits } = currencyOf(currency);
  if ((/^\s*\d*\.(\d+)\s*$/.exec(text)?.[1].length ?? 0) > digits) return { problem: `Use at most ${digits} decimal places.` };
  const minor = readAmount(text, currency);
  return minor ? { minor } : { problem: typedAmountProblem(text, currency) ?? 'Enter an amount above zero.' };
}

const entryData = (e: Entry) => ({
  id: e.id,
  kind: e.kind,
  amount: amountText(e.amountMinor, e.currency),
  currency: e.currency,
  category: categoryOf(e.kind, e.category).id,
  title: e.title,
  date: e.localDate,
});

const arrow = (before: string, after: string) => (before === after ? before : `${before} → ${after}`);

/** One entry, or what an edit makes of it. */
const entryCard = (before: Entry, today: string, after = before): Card => ({
  icon: entryIcon(before),
  title: arrow(entryName(before), entryName(after)),
  detail: [
    arrow(entryAmount(before), entryAmount(after)),
    arrow(categoryOf(before.kind, before.category).name, categoryOf(after.kind, after.category).name),
    arrow(entryDay(before, today), entryDay(after, today)),
  ].join(' · '),
});

const budgetText = (minor: number | null, currency: string) => (minor === null ? 'No budget' : formatMoney(minor, currency));

function summaryData(s: SpendingSummary) {
  const text = (minor: number) => formatMoney(minor, s.currency);
  return {
    period: s.period,
    currency: s.currency,
    earned: text(s.earned),
    spent: text(s.spent),
    monthlyBudget: s.budget === null ? null : text(s.budget),
    left: s.left === null ? null : text(s.left),
    /** Below zero is over the pace of the budget. */
    underPace: s.pace === null ? null : text(s.pace.difference),
    months: s.months.map((m) => ({ month: m.month, earned: text(m.earned), spent: text(m.spent) })),
    categories: s.categories.map((c) => ({ category: c.category, spent: text(c.spent) })),
    entriesInOtherCurrencies: s.otherCurrencyEntries,
  };
}

export function moneyTools({ entries, budgets, context, actions }: MoneySource): ModuleTool[] {
  const today = () => {
    const { now, timeZone } = context();
    return localDateString(now, timeZone);
  };
  const find = (id: string) => entries()?.find((e) => e.id === id);

  const undoOf =
    (result: ActionResult<Entry> | ActionResult<Budget>): Undo =>
    () => {
      const undone = actions.undo(result);
      return undone.ok ? { ok: true } : undone;
    };
  const doneEntry = (result: ActionResult<Entry>, data: (e: Entry) => unknown = entryData): Done =>
    result.ok ? { ok: true, card: entryCard(result.value, today()), data: data(result.value), undo: undoOf(result) } : result;
  /** Runs only if the entry is still as the card showed it. */
  const ifSame = (shown: Entry, run: () => Done) => (): Done => {
    const now = find(shown.id);
    return now && sameEntry(now, shown) ? run() : { ok: false, message: CHANGED };
  };

  return [
    defineTool<{ kind: EntryKind; amount: string; category: string; title?: string; date?: string }>(
      'log_entry',
      "Adds an expense or an income in the person's currency. Without a date it is for today.",
      { kind: kindArg, amount: amountArg, category: categoryArg, title: { type: 'string' }, date: dateArg },
      ['kind', 'amount', 'category'],
      ({ kind, amount, category, title, date }) => {
        if (!entries()) return refuse(LOADING);
        const ctx = context();
        const read = amountOf(amount, ctx.currency);
        if ('problem' in read) return refuse(read.problem);
        const tried = logEntry({ kind, amountMinor: read.minor, category, title, localDate: date }, ctx);
        if (!tried.ok) return refuse(tried.message);
        // The day that was shown, also after midnight.
        const input = { kind, amountMinor: read.minor, category, title, localDate: tried.value.localDate };
        return {
          kind: 'run',
          question: 'Add this entry?',
          card: entryCard(tried.value, today()),
          confirm: 'Add entry',
          destructive: false,
          run: () => doneEntry(actions.addEntry(input, 'assistant')),
        };
      },
    ),
    defineTool<{ id: string; kind?: EntryKind; amount?: string; category?: string; title?: string; date?: string }>(
      'edit_entry',
      'Changes the given fields of an entry. The amount is in the currency of the entry.',
      { id: idArg, kind: kindArg, amount: amountArg, category: categoryArg, title: { type: 'string' }, date: dateArg },
      ['id'],
      ({ id, kind, amount, category, title, date }) => {
        if (!entries()) return refuse(LOADING);
        const before = find(id);
        if (!before) return refuse(GONE);
        const changes: EntryChanges = { kind, category, title, localDate: date };
        if (amount !== undefined) {
          const read = amountOf(amount, before.currency);
          if ('problem' in read) return refuse(read.problem);
          changes.amountMinor = read.minor;
        }
        const tried = editEntry(before, changes, context());
        if (!tried.ok) return refuse(tried.message);
        if (sameEntry(tried.value, before)) return refuse(NO_CHANGE);
        return {
          kind: 'ask',
          question: 'Change this entry?',
          card: entryCard(before, today(), tried.value),
          confirm: 'Change entry',
          destructive: false,
          run: ifSame(before, () => doneEntry(actions.editEntry(before, changes))),
        };
      },
    ),
    defineTool<{ id: string }>('delete_entry', 'Deletes an entry.', { id: idArg }, ['id'], ({ id }) => {
      if (!entries()) return refuse(LOADING);
      const before = find(id);
      if (!before) return refuse(GONE);
      const tried = deleteEntry(before, context());
      if (!tried.ok) return refuse(tried.message);
      return {
        kind: 'ask',
        question: 'Delete this entry?',
        card: entryCard(before, today()),
        confirm: 'Delete entry',
        destructive: true,
        run: ifSame(before, () => doneEntry(actions.deleteEntry(before), (e) => ({ deleted: e.id }))),
      };
    }),
    defineTool<{ amount: string | null }>(
      'set_budget',
      "Sets the monthly budget in the person's currency, or removes it with null.",
      { amount: { ...amountArg, type: ['string', 'null'] } },
      ['amount'],
      ({ amount }) => {
        const list = budgets();
        if (!list) return refuse('The budget is still loading. Try again in a moment.');
        const ctx = context();
        const budgetNow = () => budgets()?.find((b) => b.currency === ctx.currency)?.monthlyMinor ?? null;
        let minor: number | null = null;
        if (amount !== null) {
          const read = amountOf(amount, ctx.currency);
          if ('problem' in read) return refuse(read.problem);
          minor = read.minor;
        }
        const before = budgetNow();
        if (minor === before) return refuse(NO_CHANGE);
        const tried = setBudget(list.find((b) => b.currency === ctx.currency) ?? null, minor, ctx);
        if (!tried.ok) return refuse(tried.message);
        const card = (detail: string): Card => ({ icon: icons.money, title: 'Monthly budget', detail });
        return {
          kind: 'ask',
          question: minor === null ? 'Remove the monthly budget?' : 'Change the monthly budget?',
          card: card(arrow(budgetText(before, ctx.currency), budgetText(minor, ctx.currency))),
          confirm: minor === null ? 'Remove budget' : 'Set budget',
          destructive: minor === null,
          run: () => {
            if (budgetNow() !== before || context().currency !== ctx.currency) return { ok: false, message: CHANGED };
            const result = actions.setBudget(minor);
            if (!result.ok) return result;
            const text = budgetText(minor, ctx.currency);
            return { ok: true, card: card(text), data: { monthlyBudget: minor === null ? null : text }, undo: undoOf(result) };
          },
        };
      },
    ),
    defineTool<{ period: Period }>(
      'get_spending_summary',
      'Income, spending, budget and categories of this month, the last 6 months or the last 12.',
      { period: { type: 'string', enum: ['month', 'sixMonths', 'year'] } },
      ['period'],
      ({ period }) => {
        const [list, set] = [entries(), budgets()];
        if (!list || !set) return refuse(LOADING);
        return { kind: 'read', data: summaryData(getSpendingSummary(list, set, { period, currency: context().currency, today: today() })) };
      },
    ),
    defineTool<EntryFilter>(
      'list_entries',
      `Entries of the last 12 months, newest first, at most ${MAX_ROWS}. All filters are optional.`,
      {
        from: dateArg,
        to: dateArg,
        kind: kindArg,
        category: categoryArg,
        text: { type: 'string', description: "Part of the title or of the category's name." },
        limit: { type: 'integer', minimum: 1, maximum: MAX_ROWS },
      },
      [],
      ({ limit = MAX_ROWS, ...filter }) => {
        const list = entries();
        if (!list) return refuse(LOADING);
        const found = listEntries(list, filter);
        return { kind: 'read', data: { entries: found.slice(0, limit).map(entryData), found: found.length } };
      },
    ),
  ];
}
