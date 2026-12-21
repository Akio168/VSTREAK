import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const from = supabase.from as jest.Mock;

function chain(pages: unknown[][]) {
  const range = jest.fn();
  pages.forEach((data) => range.mockReturnValueOnce(Promise.resolve({ data, error: null })));
  range.mockReturnValue(Promise.resolve({ data: [], error: null }));
  return {
    select: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range,
  } as Record<string, jest.Mock>;
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('loads non-deleted measurements and maps them', async () => {
  const builder = chain([[{ id: 'b1', measured_at: '2026-12-21T08:00:00.000Z', local_date: '2026-12-21', weight_kg: '79.5' }]]);
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useBodyMeasurements(), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(from).toHaveBeenCalledWith('body_measurements');
  expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  expect(result.current.data).toEqual([
    { id: 'b1', measuredAt: '2026-12-21T08:00:00.000Z', localDate: '2026-12-21', weightKg: 79.5 },
  ]);
});
