import { onlineManager } from '@tanstack/react-query';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { assistantClient } from '@/core/assistant/client';
import type { AssistantRequest } from '@/core/assistant/types';

const mockInvoke = jest.fn();
jest.mock('@/core/supabase/client', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } } }));

const request: AssistantRequest = {
  protocol: 1,
  messages: [{ role: 'user', id: '1', text: 'Hi' }],
  tools: [],
  today: '2027-01-02',
  timeZone: 'Asia/Singapore',
  currency: 'SGD',
  screen: null,
};
const signal = new AbortController().signal;
const http = (status: number, body: unknown) =>
  new FunctionsHttpError({ status, json: async () => body } as unknown as Response);
const ask = (error: unknown) => {
  mockInvoke.mockResolvedValue({ data: null, error });
  return assistantClient(request, signal);
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => onlineManager.setOnline(true));

test('calls the function with the request, Stop’s signal and more time than the server takes', async () => {
  const reply = { text: 'Hello.', toolCalls: [] };
  mockInvoke.mockResolvedValue({ data: reply, error: null });
  expect(await assistantClient(request, signal)).toEqual({ ok: true, reply });
  expect(mockInvoke).toHaveBeenCalledWith('assistant', { body: request, signal, timeout: 60_000 });
});

test('the daily limit', async () => {
  expect(await ask(http(429, { error: 'limit_reached' }))).toEqual({ ok: false, reason: 'limit' });
});

test.each([
  ['not deployed', http(404, { code: 'NOT_FOUND' })],
  ['a rate limit of the gateway', http(429, { message: 'Too many requests' })],
  ['a signed-out token', http(401, { msg: 'Invalid JWT' })],
  ['a server error', http(502, { error: 'unavailable' })],
  ['no time left', new FunctionsFetchError({ name: 'AbortError' })],
])('%s is a failure', async (_, error) => {
  expect(await ask(error)).toEqual({ ok: false, reason: 'failed' });
});

test('an unreadable error body and a thrown call are failures', async () => {
  const broken = new FunctionsHttpError({
    status: 500,
    json: async () => {
      throw new SyntaxError('not JSON');
    },
  } as unknown as Response);
  expect(await ask(broken)).toEqual({ ok: false, reason: 'failed' });
  mockInvoke.mockRejectedValue(new Error('boom'));
  expect(await assistantClient(request, signal)).toEqual({ ok: false, reason: 'failed' });
});

test('without a connection it is offline', async () => {
  onlineManager.setOnline(false);
  expect(await ask(new FunctionsFetchError(new TypeError('Network request failed')))).toEqual({ ok: false, reason: 'offline' });
});
