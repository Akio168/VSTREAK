/** A connection to any OpenAI-compatible chat API. Which one is configuration, not code. */
export type ModelConfig = { baseUrl: string; model: string; apiKey: string; extraBody: Record<string, unknown> };

export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string | ContentPart[] };
export type JsonReply = { ok: true; text: string } | { ok: false; reason: 'http' | 'timeout' | 'network' | 'incomplete'; status?: number };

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

/** Asks for one JSON answer. Never throws, and never returns the provider's own error text. */
export async function requestJson(
  config: ModelConfig,
  request: { messages: ChatMessage[]; maxTokens: number; timeoutMs: number },
  fetchFn: typeof fetch = fetch,
): Promise<JsonReply> {
  const signal = AbortSignal.timeout(request.timeoutMs);
  try {
    const response = await fetchFn(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        ...config.extraBody,
        model: config.model,
        messages: request.messages,
        max_tokens: request.maxTokens,
        temperature: 0,
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal,
    });
    if (!response.ok) return { ok: false, reason: 'http', status: response.status };
    const body = await response.json();
    const choice = body?.choices?.[0];
    const text = choice?.message?.content;
    // "length" is a cut-off answer, and JSON mode can return blanks.
    if (choice?.finish_reason !== 'stop' || typeof text !== 'string' || text.trim() === '') {
      return { ok: false, reason: 'incomplete' };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, reason: signal.aborted ? 'timeout' : 'network' };
  }
}
