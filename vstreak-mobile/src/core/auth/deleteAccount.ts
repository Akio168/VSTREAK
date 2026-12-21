import { supabase } from '@/core/supabase/client';
import type { AuthResult } from '@/core/auth/AuthProvider';

export async function deleteAccount(): Promise<AuthResult> {
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) return { ok: false, message: 'Could not delete the account. Try again.' };
  // The server-side user is gone, so only clear the local session.
  await supabase.auth.signOut({ scope: 'local' });
  return { ok: true };
}
