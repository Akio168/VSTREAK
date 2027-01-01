import { json, serveUser } from '../_shared/auth.ts';
import { readBody } from '../_shared/body.ts';
import { wholeNumber } from '../_shared/env.ts';
import { readModelConfig, requestTools } from '../_shared/modelClient.ts';
import { assistant } from './handler.ts';
import { MAX_BODY_BYTES } from './request.ts';

const env = (name: string) => Deno.env.get(name);

serveUser(async (req, admin, userId) => {
  const rawBody = await readBody(req, MAX_BODY_BYTES);
  if (rawBody === null) return json(400, { error: 'invalid_request' });

  let config: ReturnType<typeof readModelConfig>;
  try {
    config = readModelConfig(env);
  } catch {
    config = null;
  }
  if (!config) {
    console.error('assistant: model_not_configured');
    return json(500, { error: 'unavailable' });
  }
  const model = config;

  const { status, body } = await assistant(rawBody, {
    reserve: async () => {
      const limit = wholeNumber(env, 'ASSISTANT_DAILY_LIMIT', 100);
      const { data, error } = await admin.rpc('reserve_ai_use', { p_user_id: userId, p_feature: 'assistant', p_limit: limit });
      if (error) throw error;
      return data as number | null;
    },
    ask: (messages, tools) =>
      requestTools(model, { messages, tools, maxTokens: wholeNumber(env, 'ASSISTANT_MAX_TOKENS', 2000), timeoutMs: 45_000 }),
    newId: () => crypto.randomUUID(),
    log: (code) => console.error(`assistant: ${code}`),
  });
  return json(status, body);
});
