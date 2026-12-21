import { supabase } from '@/core/supabase/client';
import type { AuthResult } from '@/core/auth/AuthProvider';

const FAILURE: AuthResult = { ok: false, message: 'Could not delete the account. Try again.' };

/** Never throws: every failure becomes a result the screen can show. */
export async function deleteAccount(): Promise<AuthResult> {
  try {
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) return FAILURE;
  } catch {
    return FAILURE;
  }
  try {
    // The server-side user is gone, so only clear the local session.
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // The account is already deleted; the next auth refresh drops the stale session.
  }
  return { ok: true };
}
