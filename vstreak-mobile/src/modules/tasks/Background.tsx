import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/core/auth/AuthProvider';
import { useCalendarSwitch } from '@/core/calendar/calendarSwitch';
import { phoneCalendar } from '@/core/calendar/phoneCalendar';
import { resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { useMissedNotice } from '@/core/reminders/missedNotice';
import { reminders } from '@/core/reminders/reminders';
import { WorkoutTodayValue } from '@/core/training/workoutToday';
import { useToday } from '@/core/useToday';
import { wantedEvents } from '@/modules/tasks/calendarEvents';
import { clearNotice } from '@/modules/tasks/components/notice';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { occurrencesOn } from '@/modules/tasks/occurrences';
import { wantedReminders } from '@/modules/tasks/reminders';

/** What the module does whichever tab is open. */
export function TasksBackground() {
  return (
    <>
      <WorkoutTodayValue>{(finished) => <TickOnWorkout finished={finished === true} />}</WorkoutTodayValue>
      <PlanReminders />
      <PlanCalendar />
    </>
  );
}

/** Runs it now, and again each time the app comes to the front. Returns what stops that. */
function nowAndInFront(run: () => void): () => void {
  run();
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') run();
  });
  return () => subscription.remove();
}

/** Keeps the phone's reminders in step: after each change, on a new day, and when the app comes to the front. */
function PlanReminders() {
  const { data } = useTaskState();
  const { data: profile } = useProfile();
  const { today } = useToday();
  const missedNotice = useMissedNotice();
  const timeZone = profile && resolveTimeZone(profile.timezone);

  useEffect(() => {
    // Planning from what has not loaded would cancel everything.
    if (!data || !timeZone || !today || missedNotice === undefined) return;
    return nowAndInFront(() => void reminders.sync(wantedReminders(data, { now: new Date(), timeZone, missedNotice })));
  }, [data, timeZone, today, missedNotice]);

  return null;
}

/** Keeps VSTREAK's calendar on the phone in step at the same moments, or away while the switch is off. */
function PlanCalendar() {
  const { data } = useTaskState();
  const { data: profile } = useProfile();
  const { today } = useToday();
  const on = useCalendarSwitch();
  const timeZone = profile && resolveTimeZone(profile.timezone);

  useEffect(() => {
    // Also at each start, in case it could not be removed when the switch was turned off.
    if (on === false) void phoneCalendar.remove();
  }, [on]);

  useEffect(() => {
    if (!on || !data || !timeZone || !today) return;
    return nowAndInFront(() => void phoneCalendar.sync(wantedEvents(data, { today, timeZone })));
  }, [on, data, timeZone, today]);

  return null;
}

/** Ticks the tasks of today that ask for it once a workout is finished, also those that are added later that day. */
function TickOnWorkout({ finished }: { finished: boolean }) {
  const userId = useAuth().session?.user.id;
  const { today } = useToday();
  const { data } = useTaskState();
  const { completeTask } = useTaskActions();
  // A tick that could not be saved comes back as unticked. Trying it again at once would never end.
  const tried = useRef(new Set<string>());

  useEffect(() => {
    if (!finished || !userId || !today || !data) return;
    const keyOf = (taskId: string) => `${userId}:${today}:${taskId}`;
    const ticked = occurrencesOn(today, data.tasks, data.days)
      .filter((o) => o.task.tickOnWorkout && o.status === null && !tried.current.has(keyOf(o.task.id)))
      .filter((o) => completeTask(o.task.id, today).ok);
    ticked.forEach((o) => tried.current.add(keyOf(o.task.id)));
    // An automatic tick is now the latest action, so an Undo on screen could no longer be used.
    if (ticked.length > 0) clearNotice();
  }, [finished, userId, today, data, completeTask]);

  return null;
}
