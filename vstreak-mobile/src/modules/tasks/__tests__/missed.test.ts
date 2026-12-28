import { day, task } from '@/modules/tasks/fixtures';
import { missedTasks } from '@/modules/tasks/missed';

const TODAY = '2026-12-28';

test('a single task is missed once its day has ended, for 30 days', () => {
  const tasks = [
    task('today'),
    task('later', { localDate: '2026-12-29' }),
    task('yesterday', { localDate: '2026-12-27' }),
    task('oldest', { localDate: '2026-11-28' }),
    task('gone', { localDate: '2026-11-27' }),
  ];
  expect(missedTasks(tasks, [], TODAY).map((m) => [m.task.id, m.localDate, m.times])).toEqual([
    ['yesterday', '2026-12-27', 1],
    ['oldest', '2026-11-28', 1],
  ]);
});

test.each([
  ['done', 0],
  ['moved', 0],
  ['skipped', 0],
  ['open', 1],
  ['none', 1],
] as const)('a past day that is %s gives %i missed rows', (status, rows) => {
  const tasks = [task('a', { localDate: '2026-12-27' })];
  expect(missedTasks(tasks, [day('a', '2026-12-27', status)], TODAY)).toHaveLength(rows);
});

test('a series is one row with its latest missed day, looking back 7 days', () => {
  const tasks = [task('a', { localDate: '2026-12-01', repeatDays: 127 })];
  const days = [day('a', '2026-12-27', 'done'), day('a', '2026-12-25', 'skipped')];
  // 21 to 27 December, without the 27th and the 25th.
  expect(missedTasks(tasks, days, TODAY)).toEqual([{ task: tasks[0], localDate: '2026-12-26', times: 5 }]);
});

test('the latest come first, over the end of a year', () => {
  const tasks = [task('old', { localDate: '2026-12-30' }), task('new', { localDate: '2027-01-01' })];
  expect(missedTasks(tasks, [], '2027-01-02').map((m) => m.task.id)).toEqual(['new', 'old']);
});

test('a series that ends before it starts is never missed', () => {
  const tasks = [task('a', { localDate: '2026-12-25', repeatDays: 127, repeatUntil: '2026-12-24' })];
  expect(missedTasks(tasks, [], TODAY)).toEqual([]);
});
