import { dayTape } from '@/modules/food/tape';
import { item, meal } from '@/modules/food/testing';

jest.mock('@/core/offline/OfflineProvider', () => ({ createAppQueryClient: jest.fn() }));

const eaten = (id: string, kcal: number, hour: number) =>
  meal(id, { eatenAt: `2026-12-21T${String(hour).padStart(2, '0')}:00:00.000Z`, items: [item(id, { kcal })] });

test('gives each meal its share of the target, oldest first', () => {
  const tape = dayTape([eaten('b', 600, 12), eaten('a', 400, 8)], 2000);
  expect(tape.segments.map((s) => [s.meal.id, s.share])).toEqual([
    ['a', 0.2],
    ['b', 0.3],
  ]);
  expect(tape).toMatchObject({ total: 1000, left: 1000, free: 0.5, mark: null });
});

test('over the target, the bar is what was eaten and the target is a mark on it', () => {
  expect(dayTape([eaten('a', 2500, 8)], 2000)).toMatchObject({ left: -500, free: 0, mark: 0.8 });
});

test('without a target the meals fill the bar, and an empty day leaves it free', () => {
  expect(dayTape([eaten('a', 400, 8)], null)).toMatchObject({ left: null, free: 0, mark: null });
  expect(dayTape([], null)).toMatchObject({ total: 0, free: 1 });
});
