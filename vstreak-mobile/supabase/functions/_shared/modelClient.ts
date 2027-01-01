/** A connection to any OpenAI-compatible chat API. Which one is configuration, not code. */
export type ModelConfig = { baseUrl: string; model: string; apiKey: string; extraBody: Record<string, unknown> };

export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string | ContentPart[] };
export type JsonReply = { ok: true; text: string } | Failure;

/** Null when no key is set. Throws when MODEL_EXTRA_BODY is not a JSON object. */
export function readModelConfig(env: (name: string) => string | undefined): ModelConfig | null {
  const apiKey = env('MODEL_API_KEY');
  if (!apiKey) return null;
  // DeepSeek thinks by default, which is slow and billed. Another provider may refuse this field: set it to {} there.
  const extraBody: unknown = JSON.parse(env('MODEL_EXTRA_BODY') || '{"thinking":{"type":"disabled"}}');
  if (typeof extraBody !== 'object' || extraBody === null || Array.isArray(extraBody)) {
    throw new Error('MODEL_EXTRA_BODY must be a JSON object');
  }
  return {
    baseUrl: (env('MODEL_BASE_URL') || 'https://api.deepseek.com').replace(/\/+$/, ''),
    model: env('MODEL_NAME') || 'deepseek-flash',
    apiKey,
    extraBody: extraBody as Record<string, unknown>,
  };
}

type Failure = { ok: false; reason: 'http' | 'timeout' | 'network' | 'incomplete'; status?: number };
type Choice = { finish_reason?: unknown; message?: { content?: unknown; tool_calls?: unknown } };

/** One chat completion. Never throws, and never returns the provider's own error text. */
async function complete(
  config: ModelConfig,
  fields: Record<string, unknown>,
  timeoutMs: number,
  fetchFn: typeof fetch,
): Promise<{ ok: true; choice: Choice | undefined } | Failure> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetchFn(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ ...config.extraBody, model: config.model, ...fields, temperature: 0, stream: false }),
      signal,
    });
    if (!response.ok) return { ok: false, reason: 'http', status: response.status };
    const body = await response.json();
    return { ok: true, choice: body?.choices?.[0] };
  } catch {
    return { ok: false, reason: signal.aborted ? 'timeout' : 'network' };
  }
}

/** Asks for one JSON answer. */
export async function requestJson(
  config: ModelConfig,
  request: { messages: ChatMessage[]; maxTokens: number; timeoutMs: number },
  fetchFn: typeof fetch = fetch,
): Promise<JsonReply> {
  const fields = { messages: request.messages, max_tokens: request.maxTokens, response_format: { type: 'json_object' } };
  const reply = await complete(config, fields, request.timeoutMs, fetchFn);
  if (!reply.ok) return reply;
  const text = reply.choice?.message?.content;
  // "length" is a cut-off answer, and JSON mode can return blanks.
  if (reply.choice?.finish_reason !== 'stop' || typeof text !== 'string' || text.trim() === '') {
    return { ok: false, reason: 'incomplete' };
  }
  return { ok: true, text };
}

export type ToolDefinition = { name: string; description: string; parameters: unknown };
export type ModelMessage =
  | { role: 'system' | 'user'; content: string }
  | {
      role: 'assistant';
      content: string;
      tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
    }
  | { role: 'tool'; tool_call_id: string; content: string };
/** `arguments` is the model's own text, which may not be valid JSON. */
export type ModelToolCall = { name: string; arguments: string };
export type ToolReply = { ok: true; text: string; toolCalls: ModelToolCall[] } | Failure;

const asText = (value: unknown) => (typeof value === 'string' ? value : '');

/** Asks for the next message of a conversation, which may call tools. The provider's call ids are not passed on. */
export async function requestTools(
  config: ModelConfig,
  request: { messages: ModelMessage[]; tools: ToolDefinition[]; maxTokens: number; timeoutMs: number },
  fetchFn: typeof fetch = fetch,
): Promise<ToolReply> {
  const { messages, tools, maxTokens, timeoutMs } = request;
  // An empty list is refused by some providers.
  const offered = tools.length > 0 ? { tools: tools.map((tool) => ({ type: 'function', function: tool })) } : {};
  const reply = await complete(config, { messages, ...offered, max_tokens: maxTokens }, timeoutMs, fetchFn);
  if (!reply.ok) return reply;
  const { finish_reason: finish, message } = reply.choice ?? {};
  const text = asText(message?.content);
  const calls: unknown[] = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
  const toolCalls = calls.map((call) => {
    const fn = (call as { function?: { name?: unknown; arguments?: unknown } } | null)?.function;
    return { name: asText(fn?.name), arguments: asText(fn?.arguments) };
  });
  if ((finish !== 'stop' && finish !== 'tool_calls') || (text.trim() === '' && toolCalls.length === 0)) {
    return { ok: false, reason: 'incomplete' };
  }
  return { ok: true, text, toolCalls };
}
