import { readModelConfig, requestJson, type ModelConfig } from '../functions/_shared/modelClient';

const envOf = (values: Record<string, string>) => (name: string) => values[name];

const config: ModelConfig = { baseUrl: 'https://model.test', model: 'm', apiKey: 'k', extraBody: {} };
const request = { messages: [{ role: 'user' as const, content: 'json' }], maxTokens: 10, timeoutMs: 1000 };

const reply = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
const fetchOf = (response: Response) => jest.fn(async () => response) as unknown as typeof fetch & jest.Mock;
const answer = (content: unknown, finish = 'stop') => reply(200, { choices: [{ finish_reason: finish, message: { content } }] });

describe('readModelConfig', () => {
  test('no key', () => {
    expect(readModelConfig(envOf({ MODEL_NAME: 'x' }))).toBeNull();
  });

  test('no other settings', () => {
    expect(readModelConfig(envOf({ MODEL_API_KEY: 'k' }))).toEqual({
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      apiKey: 'k',
      extraBody: { thinking: { type: 'disabled' } },
    });
  });

  test('other settings replace the defaults', () => {
    const env = envOf({ MODEL_API_KEY: 'k', MODEL_BASE_URL: 'https://other.test/v1/', MODEL_NAME: 'n', MODEL_EXTRA_BODY: '{}' });
    expect(readModelConfig(env)).toEqual({ baseUrl: 'https://other.test/v1', model: 'n', apiKey: 'k', extraBody: {} });
  });

  test.each(['[]', '{broken', '"text"', 'null'])('MODEL_EXTRA_BODY %s throws', (value) => {
    expect(() => readModelConfig(envOf({ MODEL_API_KEY: 'k', MODEL_EXTRA_BODY: value }))).toThrow();
  });
});

describe('requestJson', () => {
  test('sends one JSON request with the key in the header', async () => {
    const fetchFn = fetchOf(answer('{}'));
    expect(await requestJson(config, request, fetchFn)).toEqual({ ok: true, text: '{}' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://model.test/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer k');
    expect(JSON.parse(init.body)).toEqual({
      model: 'm',
      messages: request.messages,
      max_tokens: 10,
      temperature: 0,
      response_format: { type: 'json_object' },
      stream: false,
    });
  });

  test('the fixed fields win over MODEL_EXTRA_BODY', async () => {
    const fetchFn = fetchOf(answer('{}'));
    await requestJson({ ...config, extraBody: { model: 'other', stream: true, top_p: 0.5 } }, request, fetchFn);
    const body = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(body).toMatchObject({ model: 'm', stream: false, top_p: 0.5 });
  });

  test.each([
    ['cut off', answer('{}', 'length')],
    ['filtered', answer('{}', 'content_filter')],
    ['out of resources', answer('{}', 'insufficient_system_resource')],
    ['aborted', answer('{}', 'aborted')],
    ['empty', answer('')],
    ['blank', answer('  \n ')],
    ['missing content', answer(null)],
    ['without choices', reply(200, {})],
  ])('an answer that is %s is incomplete', async (_name, response) => {
    expect(await requestJson(config, request, fetchOf(response))).toEqual({ ok: false, reason: 'incomplete' });
  });

  test('an error status is reported without the body', async () => {
    const result = await requestJson(config, request, fetchOf(reply(402, { error: { message: 'secret-detail' } })));
    expect(result).toEqual({ ok: false, reason: 'http', status: 402 });
    expect(JSON.stringify(result)).not.toContain('secret-detail');
  });

  test('no answer in time', async () => {
    const hangs = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as unknown as typeof fetch;
    expect(await requestJson(config, { ...request, timeoutMs: 10 }, hangs)).toEqual({ ok: false, reason: 'timeout' });
  });

  test('a lost connection', async () => {
    const lost = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await requestJson(config, request, lost)).toEqual({ ok: false, reason: 'network' });
  });
});
