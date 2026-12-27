import { heatLevel, levelsOf, muscleIntensity } from '@/modules/gym/muscles';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { GymSet } from '@/modules/gym/types';

const week = { start: '2026-12-21', end: '2026-12-27' };
const aSet = (exerciseId: string, localDate = '2026-12-22', isWarmup = false): GymSet => ({
  id: `${exerciseId}-${localDate}`,
  sessionId: 's',
  exerciseId,
  weightKg: 50,
  reps: 8,
  isWarmup,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
});
const regions: RegionMap = {
  press: [{ region: 'front_delts', weight: 1 }, { region: 'triceps', weight: 0.5 }, { region: 'side_delts', weight: 0.4 }],
};
const find = (list: ReturnType<typeof muscleIntensity>, group: string) => list.find((m) => m.group === group);

test.each([[0, 0], [0.2, 1], [4.9, 1], [5, 2], [8.9, 2], [9, 3], [12.9, 3], [13, 4], [40, 4]])('heatLevel(%s) is %s', (sets, level) => {
  expect(heatLevel(sets)).toBe(level);
});

test('a set counts once per group, at its most involved region', () => {
  const list = muscleIntensity([aSet('press'), aSet('press')], regions, week);
  expect(find(list, 'shoulders')).toEqual({ group: 'shoulders', sets: 2, level: 1 });
  expect(find(list, 'triceps')).toEqual({ group: 'triceps', sets: 1, level: 1 });
  expect(list[0].group).toBe('shoulders');
  expect(list).toHaveLength(14);
});

test('warm-ups, other weeks and exercises without regions do not count; the week includes both ends', () => {
  const sets = [aSet('press', '2026-12-21'), aSet('press', '2026-12-27'), aSet('press', '2026-12-20'), aSet('press', '2026-12-28'), aSet('press', '2026-12-22', true), aSet('unknown')];
  expect(find(muscleIntensity(sets, regions, week), 'shoulders')?.sets).toBe(2);
});

test('ten sets at 0.5 are exactly 5, not just under', () => {
  const list = muscleIntensity(Array.from({ length: 10 }, () => aSet('press')), regions, week);
  expect(levelsOf(list)).toMatchObject({ triceps: 2, shoulders: 3, chest: 0 });
});
