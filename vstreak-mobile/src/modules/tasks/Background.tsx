import { useEffect, useRef } from 'react';
import { useAuth } from '@/core/auth/AuthProvider';
import { WorkoutTodayValue } from '@/core/training/workoutToday';
import { useToday } from '@/core/useToday';
import { clearNotice } from '@/modules/tasks/components/notice';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { occurrencesOn } from '@/modules/tasks/occurrences';

/** What the module does whichever tab is open. */
export function TasksBackground() {
  return <WorkoutTodayValue>{(finished) => <TickOnWorkout finished={finished === true} />}</WorkoutTodayValue>;
}

/** Ticks today's tasks that ask for it when a workout is finished. */
function TickOnWorkout({ finished }: { finished: boolean }) {
  const userId = useAuth().session?.user.id;
  const { today } = useToday();
  const { data } = useTaskState();
  const { completeTask } = useTaskActions();
  // Once a day: a tick that was taken back, or that could not be saved, is not made again.
  const handled = useRef<string>(undefined);

  useEffect(() => {
    if (!finished || !userId || !today || !data) return;
    const key = `${userId}:${today}`;
    if (handled.current === key) return;
    const due = occurrencesOn(today, data.tasks, data.days).filter((o) => o.task.tickOnWorkout && o.status === null);
    const results = due.map((o) => completeTask(o.task.id, today));
    if (!results.every((r) => r.ok)) return;
    handled.current = key;
    // An automatic tick is now the latest action, so an Undo on screen could no longer be used.
    if (results.length > 0) clearNotice();
  }, [finished, userId, today, data, completeTask]);

  return null;
}
