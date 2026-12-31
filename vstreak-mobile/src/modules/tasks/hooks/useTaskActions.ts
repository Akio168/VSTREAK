import { useMemo } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { ActionResult } from '@/core/actions';
import { useAuth } from '@/core/auth/AuthProvider';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { newId } from '@/core/offline/ids';
import { useWriteRecord, WRITE_KEY, type WriteRequest } from '@/core/offline/writes';
import { useProfile } from '@/core/profile/profile';
import type { ClockOptions } from '@/core/useToday';
import { xpKeys } from '@/core/xp/events';
import {
  completeTask,
  createTask,
  deleteTask,
  editTask,
  moveTask,
  reopenTask,
  skipTask,
  type ActionContext,
  type Destination,
  type TaskChanges,
  type TaskInput,
} from '@/modules/tasks/api';
import { taskKeys } from '@/modules/tasks/keys';
import { changeOf } from '@/modules/tasks/mappers';
import { applyChange, countedXp, type Change, type TaskState } from '@/modules/tasks/state';
import type { TaskSource } from '@/modules/tasks/types';

const SIGNED_OUT = { ok: false, message: 'You are signed out. Sign in again to save.' } as const;
const NO_PROFILE = { ok: false, message: 'Your settings are still loading. Try again in a moment.' } as const;
const NOT_LOADED = { ok: false, message: 'Your tasks are still loading. Try again in a moment.' } as const;
const TOO_LATE = { ok: false, message: 'Something has changed since, so this can no longer be undone.' } as const;
const NEXT_DAY = { ok: false, message: 'The day has changed since, so this can no longer be undone.' } as const;
const TABLES = new Set(['tasks', 'task_days', 'xp_events']);

/**
 * The last thing that was done, for every screen that uses the hook. Only that can be undone: putting back what an
 * older action changed would also undo part of the newer ones. Only on the day it was done: later, putting it back
 * would also take away a day that has been missed since, and repair the streak it broke.
 */
const latest = new WeakMap<QueryClient, { result: ActionResult<Change>; day: string }>();

/**
 * The actions of `api.ts` for the signed-in user. Each changes the loaded tasks and XP total at once and writes
 * through the offline queue. What it works from is read when it is called, so a second press sees the first.
 */
export function useTaskActions(options?: ClockOptions) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const { data: profile } = useProfile();
  const { mutateAsync: write } = useWriteRecord();
  const userId = session?.user.id;
  const clock = options?.now ?? (() => new Date());

  return useMemo(() => {
    const show = (uid: string, change: Change) => {
      const key = taskKeys.state(uid);
      const before = queryClient.getQueryData<TaskState>(key);
      if (!before) return;
      const after = applyChange(before, change);
      // A fetch that is under way would put the old state back.
      void queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<TaskState>(key, after);
      const totalKey = xpKeys.total(uid);
      const total = queryClient.getQueryData<number>(totalKey);
      const gained = countedXp(after) - countedXp(before);
      if (total === undefined || gained === 0) return;
      void queryClient.cancelQueries({ queryKey: totalKey });
      queryClient.setQueryData<number>(totalKey, total + gained);
    };

    const stillWriting = () =>
      queryClient.isMutating({
        mutationKey: WRITE_KEY,
        predicate: (m) => TABLES.has((m.state.variables as WriteRequest).table),
      }) > 0;

    const save = (uid: string, writes: WriteRequest[]) => {
      // The queue has already retried a failed one; `SyncIndicator` reports what could not be saved.
      void Promise.allSettled(writes.map((request) => write(request))).then(async () => {
        // An answer before the last write would undo what is shown.
        if (stillWriting()) return;
        for (const queryKey of [taskKeys.state(uid), xpKeys.total(uid)]) {
          await queryClient.cancelQueries({ queryKey });
          void queryClient.invalidateQueries({ queryKey });
        }
      });
    };

    const context = (uid: string, source: TaskSource): ActionContext => ({
      userId: uid,
      now: clock(),
      timeZone: resolveTimeZone(profile?.timezone),
      source,
      newId,
    });

    const act = (
      run: (state: TaskState, ctx: ActionContext) => ActionResult<Change>,
      source: TaskSource = 'manual',
    ): ActionResult<Change> => {
      if (!userId) return SIGNED_OUT;
      // Today is a day in the profile's time zone.
      if (!profile) return NO_PROFILE;
      const state = queryClient.getQueryData<TaskState>(taskKeys.state(userId));
      if (!state) return NOT_LOADED;
      const ctx = context(userId, source);
      const result = run(state, ctx);
      if (result.ok && result.writes.length > 0) {
        show(userId, result.value);
        save(userId, result.writes);
        latest.set(queryClient, { result, day: localDateString(ctx.now, ctx.timeZone) });
      }
      return result;
    };

    return {
      createTask: (input: TaskInput, source?: TaskSource) => act((_, ctx) => createTask(input, ctx), source),
      completeTask: (taskId: string, localDate: string) => act((s, ctx) => completeTask(s, taskId, localDate, ctx)),
      reopenTask: (taskId: string, localDate: string) => act((s, ctx) => reopenTask(s, taskId, localDate, ctx)),
      // The source is for the task that an edit or a move of a series adds.
      editTask: (taskId: string, changes: TaskChanges, source?: TaskSource) =>
        act((s, ctx) => editTask(s, taskId, changes, ctx), source),
      moveTask: (taskId: string, localDate: string, to: Destination, source?: TaskSource) =>
        act((s, ctx) => moveTask(s, taskId, localDate, to, ctx), source),
      skipTask: (taskId: string) => act((s, ctx) => skipTask(s, taskId, ctx)),
      deleteTask: (taskId: string) => act((s, ctx) => deleteTask(s, taskId, ctx)),
      /** Puts back what the last action of this person changed. An older one, or one of another day, is refused. */
      undo: (result: ActionResult<Change>): ActionResult<Change> => {
        if (!result.ok) return result;
        if (!userId || result.undo.some((w) => w.row.user_id !== userId)) return SIGNED_OUT;
        const last = latest.get(queryClient);
        if (last?.result !== result) return TOO_LATE;
        if (!profile) return NO_PROFILE;
        if (localDateString(clock(), resolveTimeZone(profile.timezone)) !== last.day) return NEXT_DAY;
        const change = changeOf(result.undo);
        show(userId, change);
        save(userId, result.undo);
        const undone: ActionResult<Change> = { ok: true, value: change, writes: result.undo, undo: result.writes };
        latest.set(queryClient, { result: undone, day: last.day });
        return undone;
      },
    };
  }, [userId, profile, queryClient, write]);
}
