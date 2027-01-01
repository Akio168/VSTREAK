import { useMemo } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { ActionResult } from '@/core/actions';
import { useAuth } from '@/core/auth/AuthProvider';
import { resolveTimeZone } from '@/core/dates';
import { DEFAULT_CURRENCY } from '@/core/money/currencies';
import { newId } from '@/core/offline/ids';
import { useWriteRecord } from '@/core/offline/writes';
import { useProfile } from '@/core/profile/profile';
import type { ClockOptions } from '@/core/useToday';
import {
  deleteEntry,
  editEntry,
  logEntry,
  setBudget,
  type ActionContext,
  type EntryChanges,
  type EntryInput,
} from '@/modules/money/api';
import { moneyKeys } from '@/modules/money/keys';
import { applyBudgetWrites, applyEntryWrites, sameEntry } from '@/modules/money/mappers';
import type { Budget, Entry, EntrySource } from '@/modules/money/types';

const SIGNED_OUT = { ok: false, message: 'You are signed out. Sign in again to save.' } as const;
const NO_PROFILE = { ok: false, message: 'Your settings are still loading. Try again in a moment.' } as const;
const NO_BUDGETS = { ok: false, message: 'Your budget is still loading. Try again in a moment.' } as const;

const CHANGED = { ok: false, message: 'Something has changed since, so this can no longer be undone.' } as const;

const without = (entries: Entry[], id: string) => entries.filter((e) => e.id !== id);

/** The actions of `api.ts` for the signed-in user. All update a loaded list first and write through the offline queue. */
export function useMoneyActions(options?: ClockOptions) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data: profile } = useProfile();
  const { mutateAsync: write } = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  return useMemo(() => {
    const context = (uid: string, source: EntrySource = 'manual'): ActionContext => ({
      userId: uid,
      now: clock(),
      timeZone: resolveTimeZone(profile?.timezone),
      currency: profile?.currency ?? DEFAULT_CURRENCY,
      source,
      newId,
    });

    const commit = <T, L>(result: ActionResult<T>, queryKey: QueryKey, change: (list: L, value: T) => L): ActionResult<T> => {
      if (!result.ok) return result;
      const loaded = queryClient.getQueryData(queryKey) !== undefined;
      if (loaded) {
        // A fetch that is under way would put the old list back.
        void queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<L>(queryKey, (list) => list && change(list, result.value));
      }
      void Promise.all(result.writes.map((request) => write(request))).then(
        async () => {
          if (loaded) return;
          // A first load that was under way may have been answered without this write, so ask again.
          await queryClient.cancelQueries({ queryKey });
          await queryClient.invalidateQueries({ queryKey });
        },
        // The queue has already retried; `SyncIndicator` reports what could not be saved.
        () => undefined,
      );
      return result;
    };

    const addEntry = (input: EntryInput, source?: EntrySource): ActionResult<Entry> => {
      if (!userId) return SIGNED_OUT;
      // The entry keeps its currency for good, so it is not guessed.
      if (!profile) return NO_PROFILE;
      return commit(logEntry(input, context(userId, source)), moneyKeys.entries(userId), (list: Entry[], added) => [
        ...without(list, added.id),
        added,
      ]);
    };

    const changeEntry = (before: Entry, changes: EntryChanges): ActionResult<Entry> => {
      if (!userId) return SIGNED_OUT;
      return commit(editEntry(before, changes, context(userId)), moneyKeys.entries(userId), (list: Entry[], after) => [
        ...without(list, after.id),
        after,
      ]);
    };

    const removeEntry = (entry: Entry): ActionResult<Entry> => {
      if (!userId) return SIGNED_OUT;
      return commit(deleteEntry(entry, context(userId)), moneyKeys.entries(userId), (list: Entry[], gone) => without(list, gone.id));
    };

    const changeBudget = (monthlyMinor: number | null): ActionResult<Budget> => {
      if (!userId) return SIGNED_OUT;
      if (!profile) return NO_PROFILE;
      const queryKey = moneyKeys.budgets(userId);
      const budgets = queryClient.getQueryData<Budget[]>(queryKey);
      if (!budgets) return NO_BUDGETS;
      const ctx = context(userId);
      const before = budgets.find((b) => b.currency === ctx.currency) ?? null;
      return commit(setBudget(before, monthlyMinor, ctx), queryKey, (list: Budget[], after) => [
        ...list.filter((b) => b.currency !== after.currency),
        after,
      ]);
    };

    /** Puts back what an action of this person changed, unless it has been changed again since. */
    const undo = (result: ActionResult<Entry> | ActionResult<Budget>): ActionResult<Entry | Budget> => {
      if (!result.ok) return result;
      if (!userId || result.undo.some((w) => w.row.user_id !== userId)) return SIGNED_OUT;
      const { value, writes, undo: back } = result;
      const undone = { ok: true, value, writes: back, undo: writes } as const;
      if (writes[0].table === 'money_budgets') {
        const queryKey = moneyKeys.budgets(userId);
        const now = queryClient.getQueryData<Budget[]>(queryKey);
        const same = (after: Budget) => now?.some((b) => b.currency === after.currency && b.monthlyMinor === after.monthlyMinor);
        if (now && !applyBudgetWrites([], writes).every(same)) return CHANGED;
        return commit(undone, queryKey, (list: Budget[]) => applyBudgetWrites(list, back));
      }
      const queryKey = moneyKeys.entries(userId);
      const now = queryClient.getQueryData<Entry[]>(queryKey);
      const ids = new Set(writes.map((w) => w.row.id));
      const left = applyEntryWrites([], writes);
      const found = now?.filter((e) => ids.has(e.id));
      if (found && !(found.length === left.length && left.every((e) => found.some((f) => sameEntry(e, f))))) return CHANGED;
      return commit(undone, queryKey, (list: Entry[]) => applyEntryWrites(list, back));
    };

    return { addEntry, editEntry: changeEntry, deleteEntry: removeEntry, setBudget: changeBudget, undo };
  }, [userId, profile, queryClient, write]);
}
