import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';
import { useSetActions } from '@/modules/gym/hooks/useSetActions';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import { gymKeys } from '@/modules/gym/keys';
import type { Exercise, GymSet } from '@/modules/gym/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const upsert = jest.fn();
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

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

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  (supabase.from as jest.Mock).mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

test('editing a set recomputes this week\'s PRs', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, staleTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  });
  registerWriteDefaults(client);
  const earlier = aSet('a', 100, '2026-12-14');
  const thisWeek = aSet('b', 105, '2026-12-22');
  client.setQueryData(gymKeys.history('u1'), [earlier, thisWeek]);
  client.setQueryData(gymKeys.exercises('u1'), [bench]);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const now = () => new Date('2026-12-23T12:00:00Z');

  const { result } = await renderHook(() => ({ prs: useWeeklyPrs({ now }), actions: useSetActions() }), { wrapper });
  expect(result.current.prs.ready).toBe(true);
  expect(result.current.prs.prs.map((p) => p.setId)).toEqual(['b', 'b']);

  await act(async () => {
    result.current.actions.editSet(thisWeek, { weightKg: 95, reps: 5, isWarmup: false });
    await flush();
  });
  expect(result.current.prs.prs).toEqual([]);

  await act(async () => {
    result.current.actions.editSet({ ...thisWeek, weightKg: 95 }, { weightKg: 110, reps: 5, isWarmup: false });
    await flush();
  });
  expect(result.current.prs.prs.map((p) => p.weightKg)).toEqual([110, 110]);
});
