import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));

const auth = supabase.auth as unknown as Record<string, jest.Mock>;
const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

let emit: (event: string, session: unknown) => void;
const unsubscribe = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  auth.onAuthStateChange.mockImplementation((cb: typeof emit) => {
    emit = cb;
    return { data: { subscription: { unsubscribe } } };
  });
});

test('starts loading, then signedOut when there is no session', async () => {
  // v14's async renderHook flushes already-resolved promises, so hold getSession open to observe 'loading'.
  let release!: (value: { data: { session: null } }) => void;
  auth.getSession.mockReturnValue(new Promise((resolve) => (release = resolve)));
  const { result } = await renderHook(() => useAuth(), { wrapper });
  expect(result.current.status).toBe('loading');
  await act(async () => release({ data: { session: null } }));
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
});

test('is signedIn when a session is restored', async () => {
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  expect(result.current.session?.user.id).toBe('u1');
});

test('reacts to auth state changes', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(async () => emit('SIGNED_IN', { user: { id: 'u2' } }));
  expect(result.current.status).toBe('signedIn');
  await act(async () => emit('SIGNED_OUT', null));
  expect(result.current.status).toBe('signedOut');
});

test('signIn returns the error message on failure', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  let outcome;
  await act(async () => {
    outcome = await result.current.signIn('a@b.co', 'wrongpass1');
  });
  expect(outcome).toEqual({ ok: false, message: 'Invalid login credentials' });
});

test('signUp reports when email confirmation is needed', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  let outcome;
  await act(async () => {
    outcome = await result.current.signUp('a@b.co', 'longenough');
  });
  expect(outcome).toEqual({ ok: true, needsConfirmation: true });
});

test('unsubscribes when unmounted', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  const { unmount, result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await unmount();
  expect(unsubscribe).toHaveBeenCalled();
});

test('signOut calls the global sign-out once when it succeeds', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signOut.mockResolvedValue({ error: null });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(async () => {
    await result.current.signOut();
  });
  expect(auth.signOut).toHaveBeenCalledTimes(1);
  expect(auth.signOut).toHaveBeenCalledWith();
});

test('signOut falls back to a local sign-out when the global one fails', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.signOut.mockResolvedValueOnce({ error: { message: 'Network request failed' } });
  auth.signOut.mockResolvedValueOnce({ error: null });
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(async () => {
    await result.current.signOut();
  });
  expect(auth.signOut).toHaveBeenCalledTimes(2);
  expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' });
});

test('is signedOut when reading the stored session fails', async () => {
  auth.getSession.mockRejectedValue(new Error('storage failure'));
  const { result } = await renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  expect(result.current.session).toBeNull();
});
