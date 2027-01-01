// What the Tasks screen says and shows about the streak and about today. The rules themselves are in `streak.ts`.
import { addDays } from '@/core/dates';
import { POINTS } from '@/core/xp/events';
import { marksFor, occurrencesOn } from '@/modules/tasks/occurrences';
import { applyChange, type Change, type TaskState } from '@/modules/tasks/state';
import { countingWonDays, dayResults, streakOf } from '@/modules/tasks/streak';
import type { DayMark } from '@/modules/tasks/types';

export type TodaySummary = {
  done: number;
  /** What is due and was not skipped or moved away. */
  total: number;
  /** Today already adds to the streak. */
  won: boolean;
  /** What happened to a task that costs today its +50. */
  dropped: 'moved' | 'skipped' | 'deleted' | null;
  /** Yesterday ended a streak. */
  lost: boolean;
};

export function todaySummary(state: TaskState, today: string): TodaySummary {
  const due = occurrencesOn(today, state.tasks, state.days).filter((o) => o.status !== 'skipped');
  const resultOf = dayResults(state);
  const yesterday = addDays(today, -1);
  const row = state.days.find((d) => d.localDate === today && d.dropped);
  return {
    done: due.filter((o) => o.status === 'done').length,
    total: due.length,
    won: resultOf(today) === 'won',
    dropped: !row
      ? null
      : row.status === 'skipped'
        ? 'skipped'
        : state.tasks.some((t) => t.id === row.taskId)
          ? 'moved'
          : 'deleted',
    // Counted as on yesterday, which does not end its own streak: what is left is what it ended.
    lost: resultOf(yesterday) === 'broken' && streakOf({ ...state, today: yesterday }) > 0,
  };
}

/** Lit only when today adds to the streak, otherwise the share of today that is done. */
export const flameFill = ({ done, total, won }: TodaySummary): 'lit' | number => (won ? 'lit' : total ? done / total : 0);

export function streakLine({ done, total, won, dropped, lost }: TodaySummary, streak: number, hasTasks: boolean): string {
  const left = total - done;
  const holds = `Your streak stays at ${streak}.`;
  if (won) return left > 0 ? `Today already counts. ${left} more to do.` : 'Done for today. See you tomorrow.';
  if (!hasTasks && streak === 0) return 'Add your first task to start a streak.';
  if (dropped) {
    const why = `A task was ${dropped} today, so no +${POINTS.day}.`;
    if (streak === 0) return why;
    return `${why} ${left > 0 ? `Finish the rest to keep your ${streak}.` : holds}`;
  }
  if (total === 0) return streak > 0 ? `Nothing due today. ${holds}` : 'Nothing due today.';
  if (left === 0) return 'All done today.';
  if (streak > 0) return `${left === 1 ? 'One' : `Finish ${left}`} more today to make it ${streak + 1}.`;
  const rest =
    done === 0 ? (left === 1 ? 'today’s task' : `today’s ${left} tasks`) : left === 1 ? 'the other one' : `the other ${left}`;
  return lost ? `Yesterday ended your streak. Finish ${rest} to start again.` : `Finish ${rest} to start a streak.`;
}

/** The line about XP over today's tasks. */
export function bonusText({ done, total, won, dropped }: TodaySummary): string {
  if (won) return `+${POINTS.day} XP earned today`;
  const each = `+${POINTS.task} XP a task`;
  if (dropped) return `${each} · no +${POINTS.day} today`;
  return done === total ? each : `${each} · +${POINTS.day} XP when all are done`;
}

/** The calendar's marks, with the days that add to the streak. */
export function weekMarks(state: TaskState, dates: string[], today: string): Record<string, DayMark> {
  const marks = marksFor(dates, state.tasks, state.days, today);
  const won = countingWonDays(state.tasks, state.days, state.wonDays);
  for (const date of dates) if (won.has(date)) marks[date] = 'won';
  return marks;
}

/** The streak and the XP of a tick that won today, null for any other. `state` is from before it. */
export function winOf(state: TaskState, change: Change, today: string): { days: number; gain: number } | null {
  if (!change.xp.some((e) => e.source === 'day') || dayResults(state)(today) === 'won') return null;
  return {
    days: streakOf({ ...applyChange(state, change), today }),
    gain: change.xp.reduce((sum, e) => sum + POINTS[e.source], 0),
  };
}
