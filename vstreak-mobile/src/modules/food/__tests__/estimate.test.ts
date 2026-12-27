import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/core/supabase/client';
import { requestEstimate } from '@/modules/food/estimate';

jest.mock('@/core/supabase/client', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

const invoke = supabase.functions.invoke as jest.Mock;
const food = { name: 'Rice', portion: '1 bowl', kcal: 200, proteinG: 4, carbsG: 44, fatG: 1 };

const refusal = (status: number, body: () => Promise<unknown>) => ({
  data: null,
  error: new FunctionsHttpError({ status, json: body }),
});

beforeEach(() => jest.resetAllMocks());

test('sends the photos and the note, and waits 75 seconds at most', async () => {
  invoke.mockResolvedValue({ data: { items: [food], remaining: 19 }, error: null });
  await expect(requestEstimate(['abc'], 'oil')).resolves.toEqual({ ok: true, items: [food], remaining: 19 });
  expect(invoke).toHaveBeenCalledWith('estimate-food', { body: { photos: ['abc'], note: 'oil' }, timeout: 75_000 });
});

test.each([
  [400, 'invalid_request'],
  [401, 'unauthorized'],
  [422, 'no_food'],
  [429, 'limit_reached'],
  [500, 'unavailable'],
  [502, 'unavailable'],
])('status %i gives %s', async (status, reason) => {
  invoke.mockResolvedValue(refusal(status, async () => ({ error: reason })));
  await expect(requestEstimate(['abc'], '')).resolves.toEqual({ ok: false, reason });
});

// The gateway refuses a bad token itself, in its own words.
test('a 401 without our error code is still a sign-in problem', async () => {
  invoke.mockResolvedValue(refusal(401, async () => ({ code: 401, message: 'Invalid JWT' })));
  await expect(requestEstimate(['abc'], '')).resolves.toEqual({ ok: false, reason: 'unauthorized' });
});

test.each([
  ['a timeout or lost connection', () => invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('aborted')) })],
  ['an unreadable error', () => invoke.mockResolvedValue(refusal(500, () => Promise.reject(new Error('html'))))],
  ['an unreadable answer', () => invoke.mockResolvedValue({ data: '<html>', error: null })],
  ['a thrown error', () => invoke.mockRejectedValue(new Error('x'))],
])('%s gives unavailable', async (_name, arrange) => {
  arrange();
  await expect(requestEstimate(['abc'], '')).resolves.toEqual({ ok: false, reason: 'unavailable' });
});
