import type { ChatMessage, JsonReply } from '../_shared/modelClient.ts';
import { parseEstimate } from './parse.ts';
import { buildMessages } from './prompt.ts';
import { readRequest } from './request.ts';

export type EstimateDeps = {
  /** Counts one use. Resolves to the uses left today, or null when the limit is reached. Rejects when it cannot count. */
  reserve: () => Promise<number | null>;
  ask: (messages: ChatMessage[]) => Promise<JsonReply>;
  /** Receives a short code only: never photos, notes, answers or keys. */
  log: (code: string) => void;
};

export type EstimateReply = { status: number; body: Record<string, unknown> };

const fail = (status: number, error: string): EstimateReply => ({ status, body: { error } });

export async function estimateFood(rawBody: string, deps: EstimateDeps): Promise<EstimateReply> {
  const request = readRequest(rawBody);
  if (!request) return fail(400, 'invalid_request');

  let remaining: number | null;
  try {
    remaining = await deps.reserve();
  } catch {
    deps.log('reserve_failed');
    return fail(500, 'unavailable');
  }
  if (remaining === null) return fail(429, 'limit_reached');

  const reply = await deps.ask(buildMessages(request));
  if (!reply.ok) {
    deps.log(`model_${reply.reason}${reply.status ? `_${reply.status}` : ''}`);
    return fail(502, 'unavailable');
  }
  const items = parseEstimate(reply.text);
  if (!items) {
    deps.log('model_bad_shape');
    return fail(502, 'unavailable');
  }
  if (items.length === 0) return fail(422, 'no_food');
  return { status: 200, body: { items, remaining } };
}
