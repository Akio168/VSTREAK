import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/AuthProvider';
import { addDays } from '@/core/dates';
import { supabase } from '@/core/supabase/client';
import { fetchAll } from '@/core/supabase/fetchAll';
import { useToday, type ClockOptions } from '@/core/useToday';
import { taskKeys } from '@/modules/tasks/keys';
import { rowToDay, rowToTask, TASK_COLUMNS, TASK_DAY_COLUMNS, type TaskDayRow, type TaskRow } from '@/modules/tasks/mappers';
import { HISTORY_DAYS } from '@/modules/tasks/occurrences';
import type { TaskState } from '@/modules/tasks/state';

async function fetchState(start: string): Promise<TaskState> {
  const [tasks, days, won] = await Promise.all([
    fetchAll<TaskRow>((from, to) =>
      supabase
        .from('tasks')
        .select(TASK_COLUMNS)
        .is('deleted_at', null)
        // Those with a day since then, and the series that still ran.
        .or(`local_date.gte.${start},repeat_until.gte.${start},and(repeat_days.not.is.null,repeat_until.is.null)`)
        .order('local_date')
        .order('id')
        .range(from, to),
    ),
    // Also the days of deleted tasks: a done one still counts.
    fetchAll<TaskDayRow>((from, to) =>
      supabase.from('task_days').select(TASK_DAY_COLUMNS).gte('local_date', start).order('local_date').order('task_id').range(from, to),
    ),
    fetchAll<{ local_date: string }>((from, to) =>
      supabase.from('xp_events').select('local_date').eq('source', 'day').gte('local_date', start).order('local_date').range(from, to),
    ),
  ]);
  return { tasks: tasks.map(rowToTask), days: days.map(rowToDay), wonDays: won.map((r) => r.local_date) };
}

/** The tasks and what happened to them in the last year, loaded as one so that an action changes them together. */
export function useTaskState(options?: ClockOptions) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const { today } = useToday(options);
  const start = today === null ? null : addDays(today, -HISTORY_DAYS);
  return useQuery({
    queryKey: taskKeys.state(userId),
    enabled: !!userId && start !== null,
    queryFn: () => fetchState(start!),
  });
}
