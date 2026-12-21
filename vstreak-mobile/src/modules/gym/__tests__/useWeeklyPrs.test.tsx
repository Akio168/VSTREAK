import { renderHook } from '@testing-library/react-native';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import type { Exercise, GymSet } from '@/modules/gym/types';

const mockHistory = jest.fn();
const mockExercises = jest.fn();
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted' };
const aSet = (id: string, weightKg: number, localDate: string): GymSet => ({
  id,
  sessionId: 's',
  exerciseId: 'bench',
  weightKg,
  reps: 5,
  isWarmup: false,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
});

test('is not ready until history and exercises have loaded', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  mockExercises.mockReturnValue({ data: [bench] });
  const { result } = await renderHook(() => useWeeklyPrs({ now: () => new Date('2026-12-23T12:00:00Z') }));
  expect(result.current).toEqual({ prs: [], ready: false });
});

test('returns this week\'s PRs (Monday to Sunday in the profile time zone)', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 100, '2026-12-14'), aSet('b', 105, '2026-12-22'), aSet('c', 110, '2026-12-30')] });
  mockExercises.mockReturnValue({ data: [bench] });
  const { result } = await renderHook(() => useWeeklyPrs({ now: () => new Date('2026-12-23T12:00:00Z') }));
  expect(result.current.ready).toBe(true);
  expect(result.current.prs.every((p) => p.setId === 'b')).toBe(true);
  expect(result.current.prs.length).toBe(2);
});
