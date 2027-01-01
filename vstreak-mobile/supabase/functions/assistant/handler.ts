import type { ModelMessage, ToolDefinition, ToolReply } from '../_shared/modelClient.ts';
import { buildMessages } from './prompt.ts';
import { buildReply } from './reply.ts';
import { readRequest } from './request.ts';

export type AssistantDeps = {
  /** Counts one use. Resolves to the uses left today, or null when the limit is reached. Rejects when it cannot count. */
  reserve: () => Promise<number | null>;
  ask: (messages: ModelMessage[], tools: ToolDefinition[]) => Promise<ToolReply>;
  newId: () => string;
  /** Receives a short code only: never messages, results, answers or keys. */
  log: (code: string) => void;
};

export type HandlerReply = { status: number; body: Record<string, unknown> };

const fail = (status: number, error: string): HandlerReply => ({ status, body: { error } });

export async function assistant(rawBody: string, deps: AssistantDeps): Promise<HandlerReply> {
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

  const answer = await deps.ask(buildMessages(request), request.tools);
  if (!answer.ok) {
    deps.log(`model_${answer.reason}${answer.status ? `_${answer.status}` : ''}`);
    return fail(502, 'unavailable');
  }
  const reply = buildReply(answer.text, answer.toolCalls, deps.newId);
  if (!reply) {
    deps.log('model_bad_shape');
    return fail(502, 'unavailable');
  }
  return { status: 200, body: reply };
}
