import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useExerciseRegions } from '@/modules/gym/hooks/useExerciseRegions';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const from = supabase.from as jest.Mock;

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => jest.clearAllMocks());

test('loads the non-deleted regions of one exercise and converts numeric weights', async () => {
  const builder: Record<string, jest.Mock> = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    is: jest.fn().mockResolvedValue({ data: [{ region: 'lats', weight: '1.00' }, { region: 'biceps', weight: 0.5 }], error: null }),
  };
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useExerciseRegions('e1'), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(from).toHaveBeenCalledWith('exercise_regions');
  expect(builder.eq).toHaveBeenCalledWith('exercise_id', 'e1');
  expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  expect(result.current.data).toEqual([{ region: 'lats', weight: 1 }, { region: 'biceps', weight: 0.5 }]);
});

test('does not fetch without an exercise id', async () => {
  const { result } = await renderHook(() => useExerciseRegions(undefined), { wrapper: wrapper() });
  expect(result.current.fetchStatus).toBe('idle');
  expect(from).not.toHaveBeenCalled();
});
