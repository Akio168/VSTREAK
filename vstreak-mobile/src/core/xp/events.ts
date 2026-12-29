import type { WriteRequest } from '@/core/offline/writes';

/** `refId` says what earned it: `<task id>:<date>` for a task, the date for a day. */
export type XpEvent = { source: 'task' | 'day'; refId: string; localDate: string };

export const POINTS = { task: 10, day: 50 } as const;

export const xpKeys = {
  total: (userId: string | undefined) => ['xp', 'total', userId] as const,
};

/** The ledger is only added to: the same event sent again is ignored. */
export const xpWrite = (event: XpEvent, userId: string, newId: () => string): WriteRequest => ({
  table: 'xp_events',
  row: {
    id: newId(),
    user_id: userId,
    source: event.source,
    ref_id: event.refId,
    points: POINTS[event.source],
    local_date: event.localDate,
  },
  onConflict: 'user_id,source,ref_id',
  ignoreDuplicates: true,
});
