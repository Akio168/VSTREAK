import { createClient } from '@supabase/supabase-js';

import { isTokenError } from '../functions/_shared/authError';

/** The error that supabase-js itself makes of this answer to `getUser`. */
async function errorFor(answer: () => Promise<unknown>) {
  const client = createClient('https://example.supabase.co', 'key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: answer as unknown as typeof fetch },
  });
  const { error } = await client.auth.getUser('token');
  if (!error) throw new Error('expected an error');
  return error;
}

const reply = (status: number, body: unknown) => () =>
  Promise.resolve({ ok: false, status, statusText: '', headers: { get: () => null }, json: async () => body });

test.each([
  ['a bad or expired token', reply(403, { error_code: 'bad_jwt', msg: 'invalid JWT' })],
  ['a deleted account', reply(403, { error_code: 'user_not_found', msg: 'User does not exist' })],
  ['an ended session', reply(403, { error_code: 'session_not_found', msg: 'Session not found' })],
  ['a token refused with 401', reply(401, { error_code: 'no_authorization', msg: 'No token' })],
])('%s is about the token', async (_name, answer) => {
  expect(isTokenError(await errorFor(answer))).toBe(true);
});

test.each([
  ['no connection', () => Promise.reject(new TypeError('Network request failed'))],
  ['a server error', reply(500, { msg: 'Internal error' })],
  ['an unavailable service', reply(503, { msg: 'Unavailable' })],
  ['a rate limit', reply(429, { error_code: 'over_request_rate_limit', msg: 'Too many requests' })],
  ['a refused API key', reply(401, { message: 'Invalid API key' })],
  [
    'an unreadable answer',
    () =>
      Promise.resolve({
        ok: false,
        status: 404,
        statusText: '',
        headers: { get: () => null },
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      }),
  ],
])('%s is not about the token', async (_name, answer) => {
  expect(isTokenError(await errorFor(answer))).toBe(false);
});
