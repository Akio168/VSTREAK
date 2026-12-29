import { levelOf } from '@/core/xp/levels';
import { POINTS, xpWrite } from '@/core/xp/events';

const THRESHOLDS = [
  ['Rookie', 0, 100],
  ['Grinder', 100, 250],
  ['Pro', 250, 500],
  ['Veteran', 500, 1000],
  ['All-Star', 1000, 2000],
  ['Legend', 2000, 3500],
  ['GOAT', 3500, 5500],
  ['Mythic', 5500, null],
] as const;

test.each(THRESHOLDS)('%s starts at %i', (name, from, next) => {
  expect(levelOf(from)).toEqual({ name, from, next });
});

test.each(THRESHOLDS.slice(1).map(([, from], i) => [from - 1, THRESHOLDS[i][0]]))('%i is still %s', (xp, name) => {
  expect(levelOf(xp).name).toBe(name);
});

test('far above the last threshold is still Mythic', () => {
  expect(levelOf(1_000_000)).toEqual({ name: 'Mythic', from: 5500, next: null });
});

test('a task is worth 10 and a day 50', () => {
  expect(POINTS).toEqual({ task: 10, day: 50 });
});

test('an event is added once, with its owner and points', () => {
  const event = { source: 'day', refId: '2026-12-28', localDate: '2026-12-28' } as const;
  expect(xpWrite(event, 'u1', () => 'x1')).toEqual({
    table: 'xp_events',
    row: { id: 'x1', user_id: 'u1', source: 'day', ref_id: '2026-12-28', points: 50, local_date: '2026-12-28' },
    onConflict: 'user_id,source,ref_id',
    ignoreDuplicates: true,
  });
});
