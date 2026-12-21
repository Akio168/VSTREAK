import { groupHistory } from '@/modules/gym/history';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const session = (id: string, startedAt: string): GymSession => ({
  id,
  localDate: startedAt.slice(0, 10),
  startedAt,
  endedAt: startedAt,
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
});

const aSet = (id: string, sessionId: string, exerciseId: string, performedAt: string): GymSet => ({
  id,
  sessionId,
  exerciseId,
  weightKg: 50,
  reps: 5,
  isWarmup: false,
  performedAt,
  localDate: performedAt.slice(0, 10),
  createdAt: performedAt,
});

const exercises: Exercise[] = [
  { id: 'e1', userId: null, slug: 'e1', name: 'Bench', equipment: 'free_weight', kind: 'weighted' },
];

test('sessions are newest first and empty sessions are omitted', () => {
  const sessions = [session('old', '2026-12-20T10:00:00Z'), session('new', '2026-12-22T10:00:00Z'), session('empty', '2026-12-21T10:00:00Z')];
  const sets = [aSet('a', 'old', 'e1', '2026-12-20T10:00:00Z'), aSet('b', 'new', 'e1', '2026-12-22T10:00:00Z')];
  expect(groupHistory(sessions, sets, exercises).map((h) => h.session.id)).toEqual(['new', 'old']);
});

test('sets are grouped by exercise in order of first use, and sorted by time within a group', () => {
  const sessions = [session('s', '2026-12-22T10:00:00Z')];
  const sets = [
    aSet('c', 's', 'e2', '2026-12-22T10:20:00Z'),
    aSet('b', 's', 'e1', '2026-12-22T10:10:00Z'),
    aSet('a', 's', 'e1', '2026-12-22T10:00:00Z'),
  ];
  const [entry] = groupHistory(sessions, sets, exercises);
  expect(entry.groups.map((g) => g.exerciseId)).toEqual(['e1', 'e2']);
  expect(entry.groups[0].sets.map((s) => s.id)).toEqual(['a', 'b']);
  expect(entry.groups[0].exercise?.name).toBe('Bench');
  expect(entry.groups[1].exercise).toBeNull();
});
