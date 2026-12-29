import { addDays, instantOf, localDateString } from '@/core/dates';
import type { Reminder } from '@/core/reminders/plan';
import { dayText, timeText } from '@/modules/tasks/components/format';
import { occurrencesOn } from '@/modules/tasks/occurrences';
import type { TaskState } from '@/modules/tasks/state';
import type { Occurrence } from '@/modules/tasks/types';

type Options = { now: Date; timeZone: string; missedNotice: boolean };

const MINUTE = 60_000;
const DAYS_AHEAD = 14;
/** iOS keeps 64 for one app. */
const MOST = 50;
const NOTICE_AT = 9 * 60;
/** One whose time has just passed is still wanted, or a phone that delivers late would not deliver it at all. */
const LATE = 15 * MINUTE;
export const DAY_BEFORE = 1440;

const pathOf = (localDate: string) => `/tasks?day=${localDate}`;

function taskReminder({ task, localDate }: Occurrence, timeZone: string): Reminder[] {
  const { id, title, timeMinutes, remindBefore } = task;
  if (timeMinutes === null || remindBefore === null) return [];
  // A day before is the same time on the clock, also when the clocks change in between.
  const at =
    remindBefore === DAY_BEFORE
      ? instantOf(addDays(localDate, -1), timeMinutes, timeZone)
      : new Date(instantOf(localDate, timeMinutes, timeZone).getTime() - remindBefore * MINUTE);
  const shownOn = localDateString(at, timeZone);
  const time = timeText(timeMinutes);
  const body = shownOn === localDate ? time : `${dayText(localDate, shownOn)}, ${time}`;
  return [{ id: `task:${id}:${localDate}`, at, title, body, path: pathOf(localDate) }];
}

function missedReminder(count: number, localDate: string, timeZone: string): Reminder {
  return {
    id: `missed:${localDate}`,
    at: instantOf(addDays(localDate, 1), NOTICE_AT, timeZone),
    title: 'Missed tasks',
    body: count === 1 ? '1 task was missed yesterday' : `${count} tasks were missed yesterday`,
    path: pathOf(localDate),
  };
}

/** The reminders of the next 14 days, soonest first, for what is not done, moved or skipped. */
export function wantedReminders(state: TaskState, { now, timeZone, missedNotice }: Options): Reminder[] {
  const today = localDateString(now, timeZone);
  const from = now.getTime() - LATE;
  const until = now.getTime() + DAYS_AHEAD * DAY_BEFORE * MINUTE;
  // From yesterday, whose notice comes today, to one day more, whose reminders can come the day before.
  return Array.from({ length: DAYS_AHEAD + 3 }, (_, i) => addDays(today, i - 1))
    .flatMap((date) => {
      const open = occurrencesOn(date, state.tasks, state.days).filter((o) => o.status === null || o.status === 'open');
      const notice = missedNotice && open.length > 0 ? [missedReminder(open.length, date, timeZone)] : [];
      return [...open.flatMap((o) => taskReminder(o, timeZone)), ...notice];
    })
    .filter(({ at }) => at.getTime() > from && at.getTime() <= until)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MOST);
}
