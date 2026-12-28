import { addMonths, monthOf, monthRange } from '@/core/dates';
import { categoryOf } from '@/modules/money/categories';
import type { Budget, Entry, EntryKind, MonthTotal, Pace, Period, SpendingSummary } from '@/modules/money/types';

const BARS: Record<Period, number> = { month: 6, sixMonths: 6, year: 12 };

const total = (entries: readonly Entry[], kind: EntryKind) =>
  entries.reduce((sum, e) => (e.kind === kind ? sum + e.amountMinor : sum), 0);

/** Expenses by category, largest first. */
function byCategory(entries: readonly Entry[]): SpendingSummary['categories'] {
  const sums = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== 'expense') continue;
    const { id } = categoryOf(e.kind, e.category);
    sums.set(id, (sums.get(id) ?? 0) + e.amountMinor);
  }
  return [...sums].map(([category, spent]) => ({ category, spent })).sort((a, b) => b.spent - a.spent);
}

function paceOf(entries: readonly Entry[], budget: number, today: string): Pace {
  const { days } = monthRange(monthOf(today));
  const day = Number(today.slice(8));
  const perDay = new Array<number>(days).fill(0);
  for (const e of entries) if (e.kind === 'expense') perDay[Number(e.localDate.slice(8)) - 1] += e.amountMinor;
  let sum = 0;
  const daily = perDay.slice(0, day).map((amount, i) => ({ day: i + 1, spent: (sum += amount) }));
  return { daily, days, budget, difference: Math.floor((budget * day) / days) - total(entries, 'expense') };
}

/** Totals for the period that ends with today's month, in one currency. Other currencies are counted, never added. */
export function getSpendingSummary(
  entries: readonly Entry[],
  budgets: readonly Budget[],
  { period, currency, today }: { period: Period; currency: string; today: string },
): SpendingSummary {
  const current = monthOf(today);
  const bars = Array.from({ length: BARS[period] }, (_, i) => addMonths(current, i + 1 - BARS[period]));
  const counted = new Set(period === 'month' ? [current] : bars);
  const own = entries.filter((e) => e.currency === currency);
  const inPeriod = own.filter((e) => counted.has(monthOf(e.localDate)));
  const months: MonthTotal[] = bars.map((month) => {
    const inMonth = own.filter((e) => monthOf(e.localDate) === month);
    return { month, earned: total(inMonth, 'income'), spent: total(inMonth, 'expense') };
  });
  const spent = total(inPeriod, 'expense');
  const budget = budgets.find((b) => b.currency === currency)?.monthlyMinor ?? null;
  const monthBudget = period === 'month' ? budget : null;
  return {
    period,
    currency,
    earned: total(inPeriod, 'income'),
    spent,
    budget,
    left: monthBudget === null ? null : monthBudget - spent,
    months,
    categories: byCategory(inPeriod),
    pace: monthBudget === null ? null : paceOf(inPeriod, monthBudget, today),
    otherCurrencyEntries: entries.filter((e) => e.currency !== currency && counted.has(monthOf(e.localDate))).length,
  };
}

export type EntryFilter = {
  from?: string;
  to?: string;
  kind?: EntryKind;
  category?: string;
  /** Part of the title or of the category's name. */
  text?: string;
  limit?: number;
};

const newest = (a: Entry, b: Entry) =>
  b.localDate.localeCompare(a.localDate) || b.loggedAt.localeCompare(a.loggedAt) || a.id.localeCompare(b.id);

/** Newest first. Every currency: each entry is shown in its own. */
export function listEntries(entries: readonly Entry[], { from, to, kind, category, text, limit }: EntryFilter = {}): Entry[] {
  const needle = text?.trim().toLowerCase() ?? '';
  return entries
    .filter((e) => {
      const { id, name } = categoryOf(e.kind, e.category);
      return (
        (from === undefined || e.localDate >= from) &&
        (to === undefined || e.localDate <= to) &&
        (kind === undefined || e.kind === kind) &&
        (category === undefined || id === category) &&
        (needle === '' || e.title.toLowerCase().includes(needle) || name.toLowerCase().includes(needle))
      );
    })
    .sort(newest)
    .slice(0, limit);
}
