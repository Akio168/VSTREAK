import { useMutationState } from '@tanstack/react-query';
import { WRITE_KEY, type WriteRequest } from '@/core/offline/writes';

/** What waits for a connection: a task's id, or "id:date" for what happened to it on a day. */
export function useWaitingTasks(): ReadonlySet<string> {
  const waiting = useMutationState({
    filters: { mutationKey: WRITE_KEY, status: 'pending' },
    select: (mutation) => (mutation.state.isPaused ? (mutation.state.variables as WriteRequest) : null),
  });
  return new Set(
    waiting.flatMap((request) => {
      if (request?.table === 'tasks') return [String(request.row.id)];
      return request?.table === 'task_days' ? [`${request.row.task_id}:${request.row.local_date}`] : [];
    }),
  );
}
