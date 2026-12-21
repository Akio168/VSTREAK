import { deleteAccount } from '@/core/auth/deleteAccount';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({
  supabase: {
    functions: { invoke: jest.fn() },
    auth: { signOut: jest.fn() },
  },
}));

const invoke = supabase.functions.invoke as jest.Mock;
const signOut = supabase.auth.signOut as jest.Mock;

beforeEach(() => jest.clearAllMocks());

test('calls the delete-account function, then signs out locally', async () => {
  invoke.mockResolvedValue({ error: null });
  const result = await deleteAccount();
  expect(invoke).toHaveBeenCalledWith('delete-account');
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(result).toEqual({ ok: true });
});

test('does not sign out if the function fails', async () => {
  invoke.mockResolvedValue({ error: { message: 'boom' } });
  const result = await deleteAccount();
  expect(signOut).not.toHaveBeenCalled();
  expect(result).toEqual({ ok: false, message: 'Could not delete the account. Try again.' });
});
