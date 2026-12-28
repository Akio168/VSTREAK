import type { EntryKind } from '@/modules/money/types';

export type Category = { id: string; name: string };

const OTHER: Category = { id: 'other', name: 'Other' };

export const CATEGORIES: Record<EntryKind, readonly Category[]> = {
  expense: [
    { id: 'food', name: 'Food' },
    { id: 'transport', name: 'Transport' },
    { id: 'health', name: 'Health' },
    { id: 'study', name: 'Study' },
    { id: 'shopping', name: 'Shopping' },
    { id: 'bills', name: 'Bills' },
    OTHER,
  ],
  income: [{ id: 'salary', name: 'Salary' }, { id: 'allowance', name: 'Allowance' }, OTHER],
};

export const hasCategory = (kind: EntryKind, id: string): boolean => CATEGORIES[kind].some((c) => c.id === id);

/** A category the app does not have is shown as Other. */
export const categoryOf = (kind: EntryKind, id: string): Category => CATEGORIES[kind].find((c) => c.id === id) ?? OTHER;
