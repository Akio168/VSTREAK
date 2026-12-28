// Shared by this module's tests. Nothing in the app imports it.
import type { Entry } from '@/modules/money/types';

export const entry = (id: string, over: Partial<Entry> = {}): Entry => ({
  id,
  kind: 'expense',
  amountMinor: 500,
  currency: 'SGD',
  category: 'food',
  title: '',
  localDate: '2026-12-28',
  loggedAt: '2026-12-28T04:00:00.000Z',
  source: 'manual',
  ...over,
});
