/** The parts of a supabase-js auth error that tell its kind. */
export type AuthFailure = { name: string; status?: number; code?: string };

/**
 * True when the auth server refused the caller's token. Anything else (no connection, a server error, a rate
 * limit, a refused API key) is a fault on our side, and signing in again would not help.
 */
export function isTokenError({ name, status, code }: AuthFailure): boolean {
  // The session behind the token has ended.
  if (name === 'AuthSessionMissingError') return true;
  if (name !== 'AuthApiError') return false;
  // A 401 without a code comes from the gateway, which refuses API keys.
  return status === 403 || (status === 401 && code !== undefined) || code === 'user_not_found';
}
