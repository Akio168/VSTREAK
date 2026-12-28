import { getSpendingSummary, listEntries } from '@/modules/money/summary';
import { entry } from '@/modules/money/fixtures';

const today = '2026-12-28';
const sgd = { currency: 'SGD', monthlyMinor: 90000 };
const month = { period: 'month', currency: 'SGD', today } as const;

const spent = (id: string, localDate: string, amountMinor: number, category = 'food') =>
  entry(id, { localDate, amountMinor, category });
const earned = (id: string, localDate: string, amountMinor: number) =>
  entry(id, { localDate, amountMinor, kind: 'income', category: 'salary' });

describe('getSpendingSummary', () => {
  const entries = [
    spent('a', '2026-12-01', 40000),
    spent('b', '2026-12-03', 18800, 'transport'),
    earned('c', '2026-12-25', 180000),
    spent('d', '2026-11-30', 1000),
    earned('e', '2026-07-01', 2000),
    spent('f', '2026-01-31', 300),
    spent('old', '2025-12-31', 999),
    entry('usd', { currency: 'USD', localDate: '2026-12-02', amountMinor: 5 }),
    entry('yen', { currency: 'JPY', localDate: '2026-03-02', amountMinor: 5 }),
  ];

  test('a month counts that month, with the last 6 months beside it', () => {
    const summary = getSpendingSummary(entries, [sgd], month);
    expect(summary).toMatchObject({
      period: 'month',
      currency: 'SGD',
      earned: 180000,
      spent: 58800,
      budget: 90000,
      left: 31200,
      otherCurrencyEntries: 1,
    });
    expect(summary.months).toEqual([
      { month: '2026-07', earned: 2000, spent: 0 },
      { month: '2026-08', earned: 0, spent: 0 },
      { month: '2026-09', earned: 0, spent: 0 },
      { month: '2026-10', earned: 0, spent: 0 },
      { month: '2026-11', earned: 0, spent: 1000 },
      { month: '2026-12', earned: 180000, spent: 58800 },
    ]);
  });

  test('6 months and a year count all their months, and have no left or pace', () => {
    expect(getSpendingSummary(entries, [sgd], { ...month, period: 'sixMonths' })).toMatchObject({
      earned: 182000,
      spent: 59800,
      left: null,
      pace: null,
      otherCurrencyEntries: 1,
    });
    const year = getSpendingSummary(entries, [sgd], { ...month, period: 'year' });
    expect(year).toMatchObject({ earned: 182000, spent: 60100, left: null, pace: null, otherCurrencyEntries: 2 });
    expect(year.months).toHaveLength(12);
    expect(year.months[0]).toEqual({ month: '2026-01', earned: 0, spent: 300 });
  });

  test('pace compares spending with the share of the budget up to today', () => {
    const { pace } = getSpendingSummary(entries, [sgd], month);
    // floor(90000 * 28 / 31) - 58800
    expect(pace).toMatchObject({ days: 31, budget: 90000, difference: 22490 });
    expect(pace!.daily).toHaveLength(28);
    expect(pace!.daily.slice(0, 4)).toEqual([
      { day: 1, spent: 40000 },
      { day: 2, spent: 40000 },
      { day: 3, spent: 58800 },
      { day: 4, spent: 58800 },
    ]);
    expect(pace!.daily[27]).toEqual({ day: 28, spent: 58800 });
    expect(getSpendingSummary(entries, [{ currency: 'SGD', monthlyMinor: 50000 }], month)).toMatchObject({
      left: -8800,
      pace: { difference: -13639 },
    });
  });

  test("another currency's budget, or a removed one, is no budget", () => {
    for (const budgets of [[{ currency: 'USD', monthlyMinor: 1 }], [{ currency: 'SGD', monthlyMinor: null }], []]) {
      expect(getSpendingSummary(entries, budgets, month)).toMatchObject({ budget: null, left: null, pace: null });
    }
  });

  test('categories are expenses only, largest first, with unknown ones counted as other', () => {
    const mixed = [
      spent('a', today, 100, 'bills'),
      spent('b', today, 500, 'rockets'),
      spent('c', today, 200, 'other'),
      spent('d', today, 600),
      earned('e', today, 9000),
    ];
    expect(getSpendingSummary(mixed, [], month).categories).toEqual([
      { category: 'other', spent: 700 },
      { category: 'food', spent: 600 },
      { category: 'bills', spent: 100 },
    ]);
  });

  test('a new month starts empty and keeps the earlier one in its bars', () => {
    const summary = getSpendingSummary(entries, [sgd], { ...month, today: '2027-01-01' });
    expect(summary).toMatchObject({ earned: 0, spent: 0, left: 90000, categories: [] });
    expect(summary.months[4]).toEqual({ month: '2026-12', earned: 180000, spent: 58800 });
    expect(summary.pace!.daily).toEqual([{ day: 1, spent: 0 }]);
  });
});

describe('listEntries', () => {
  const entries = [
    entry('a', { localDate: '2026-12-01', title: 'Chicken rice' }),
    entry('b', { localDate: '2026-12-28', loggedAt: '2026-12-28T01:00:00.000Z', category: 'transport' }),
    entry('c', { localDate: '2026-12-28', loggedAt: '2026-12-28T02:00:00.000Z', category: 'rockets', title: 'Fuel' }),
    entry('d', { localDate: '2026-11-15', kind: 'income', category: 'salary' }),
  ];
  const ids = (filter: Parameters<typeof listEntries>[1] = {}) => listEntries(entries, filter).map((e) => e.id);

  test('newest day first, then latest entered', () => {
    expect(ids()).toEqual(['c', 'b', 'a', 'd']);
    expect(entries[0].id).toBe('a');
  });

  test('filters by dates, kind, category and text, and limits', () => {
    expect(ids({ from: '2026-12-01', to: '2026-12-27' })).toEqual(['a']);
    expect(ids({ kind: 'income' })).toEqual(['d']);
    expect(ids({ category: 'other' })).toEqual(['c']);
    expect(ids({ text: ' CHICKEN ' })).toEqual(['a']);
    // The category's name is what an entry without a title shows.
    expect(ids({ text: 'transp' })).toEqual(['b']);
    expect(ids({ limit: 2 })).toEqual(['c', 'b']);
  });
});
