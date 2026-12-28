import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { isTokenError } from './authError.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Prefer the new SUPABASE_SECRET_KEYS map, fall back to the legacy variable. Never log or return the key.
function getServiceKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (typeof keys?.default === 'string' && keys.default) return keys.default;
  } catch {
    // Invalid JSON counts as not set.
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || undefined;
}

/** Serves POST requests of signed-in users. `admin` bypasses row-level security: use it only for `userId`. */
export function serveUser(handle: (req: Request, admin: SupabaseClient, userId: string) => Promise<Response>): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1];
    if (!token) return json(401, { error: 'unauthorized' });

    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = getServiceKey();
    if (!url || !serviceKey) return json(500, { error: 'Server misconfigured' });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    // Identify the caller from their own token; never trust a user id sent in the body.
    const { data, error } = await admin.auth.getUser(token);
    if (error && !isTokenError(error)) {
      console.error(`auth: ${error.name} ${error.status}`);
      return json(500, { error: 'unavailable' });
    }
    if (error || !data.user) return json(401, { error: 'unauthorized' });
    return handle(req, admin, data.user.id);
  });
}
