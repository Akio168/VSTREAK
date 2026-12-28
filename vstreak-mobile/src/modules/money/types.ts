export type EntryKind = 'expense' | 'income';
export type EntrySource = 'manual' | 'meal' | 'assistant' | 'import';

export type Entry = {
  id: string;
  kind: EntryKind;
  /** Whole minor units of `currency`, above zero. */
  amountMinor: number;
  currency: string;
  category: string;
  /** May be empty; the category's name is shown then. */
  title: string;
  /** The day it counts for. */
  localDate: string;
  /** ISO timestamp of when it was entered. */
  loggedAt: string;
  source: EntrySource;
};

/** One per currency. Null means no budget. */
export type Budget = { currency: string; monthlyMinor: number | null };

export type Period = 'month' | 'sixMonths' | 'year';
export type MonthTotal = { month: string; earned: number; spent: number };

export type Pace = {
  /** Spending added up day by day, from the first of the month to today. */
  daily: { day: number; spent: number }[];
  /** Days in the month. */
  days: number;
  budget: number;
  /** At or above zero is under pace, below is over. */
  difference: number;
};

export type SpendingSummary = {
  period: Period;
  currency: string;
  earned: number;
  spent: number;
  budget: number | null;
  /** Null for longer periods than a month, as is `pace`. */
  left: number | null;
  /** 6 months for a month or 6 months, 12 for a year, oldest first. */
  months: MonthTotal[];
  categories: { category: string; spent: number }[];
  pace: Pace | null;
  otherCurrencyEntries: number;
};
