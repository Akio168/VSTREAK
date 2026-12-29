import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';
import { useXpTotal } from '@/core/xp/useXpTotal';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));

const maybeSingle = jest.fn();
const eq = jest.fn(() => ({ maybeSingle }));
const select = jest.fn(() => ({ eq }));

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  (supabase.from as jest.Mock).mockReturnValue({ select });
});

const start = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useXpTotal(), { wrapper });
};

test("reads the user's total from the view", async () => {
  maybeSingle.mockResolvedValue({ data: { total: 120 }, error: null });
  const { result } = await start();
  await waitFor(() => expect(result.current).toEqual({ xp: 120, isError: false }));
  expect(supabase.from).toHaveBeenCalledWith('xp_totals');
  expect(eq).toHaveBeenCalledWith('user_id', 'u1');
});

test('a user without a row has 0, and nothing is claimed before the answer', async () => {
  let answer!: (value: unknown) => void;
  maybeSingle.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result } = await start();
  expect(result.current).toEqual({ xp: undefined, isError: false });
  answer({ data: null, error: null });
  await waitFor(() => expect(result.current.xp).toBe(0));
});

test('a failed load gives no number', async () => {
  maybeSingle.mockResolvedValue({ data: null, error: { message: 'down' } });
  const { result } = await start();
  await waitFor(() => expect(result.current).toEqual({ xp: undefined, isError: true }));
});

test('signed out, nothing is asked', async () => {
  mockUser = undefined;
  const { result } = await start();
  expect(result.current.xp).toBeUndefined();
  expect(supabase.from).not.toHaveBeenCalled();
});
