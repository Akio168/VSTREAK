import { json, serveUser } from '../_shared/auth.ts';
import { readModelConfig, requestJson } from '../_shared/modelClient.ts';
import { estimateFood } from './handler.ts';
import { MAX_BODY_CHARS } from './request.ts';

const env = (name: string) => Deno.env.get(name);

function wholeNumber(name: string, fallback: number): number {
  const value = Number(env(name) || fallback);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
}

serveUser(async (req, admin, userId) => {
  // Refused before it is read into memory.
  if (Number(req.headers.get('Content-Length')) > MAX_BODY_CHARS) return json(400, { error: 'invalid_request' });

  let config: ReturnType<typeof readModelConfig>;
  try {
    config = readModelConfig(env);
  } catch {
    config = null;
  }
  if (!config) {
    console.error('estimate-food: model_not_configured');
    return json(500, { error: 'unavailable' });
  }
  const model = config;

  const { status, body } = await estimateFood(await req.text(), {
    reserve: async () => {
      const limit = wholeNumber('FOOD_DAILY_LIMIT', 20);
      const { data, error } = await admin.rpc('reserve_ai_use', { p_user_id: userId, p_feature: 'food', p_limit: limit });
      if (error) throw error;
      return data as number | null;
    },
    ask: (messages) => requestJson(model, { messages, maxTokens: wholeNumber('FOOD_MAX_TOKENS', 2000), timeoutMs: 60_000 }),
    log: (code) => console.error(`estimate-food: ${code}`),
  });
  return json(status, body);
});
