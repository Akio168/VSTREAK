import { act, renderHook } from '@testing-library/react-native';
import { readBase64 } from '@/core/photos/preparePhoto';
import { requestEstimate, type EstimateResult } from '@/modules/food/estimate';
import { useEstimate } from '@/modules/food/hooks/useEstimate';
import { flush, setup } from '@/modules/food/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: {} }));
jest.mock('@/core/photos/preparePhoto', () => ({ readBase64: jest.fn() }));
jest.mock('@/modules/food/estimate', () => ({ requestEstimate: jest.fn() }));

const request = requestEstimate as jest.Mock;
const read = readBase64 as jest.Mock;
const photos = [{ id: 'p1', uri: 'file:///p1.jpg' }];
const answer: EstimateResult = { ok: true, items: [], remaining: 3 };

let release: (result: EstimateResult) => void;

beforeEach(() => {
  jest.resetAllMocks();
  read.mockImplementation(async (photo) => `data-${photo.id}`);
  request.mockImplementation(() => new Promise((resolve) => (release = resolve)));
});

async function start() {
  const { wrapper, client } = setup();
  const hook = await renderHook(() => useEstimate(), { wrapper });
  let pending!: Promise<EstimateResult | null>;
  await act(async () => {
    pending = hook.result.current.estimate(photos, 'oil');
    await flush();
  });
  return { ...hook, client, pending: () => pending };
}

test('reads the photos, reports that it is running, and returns the answer', async () => {
  const { result, pending, client } = await start();
  expect(result.current.running).toBe(true);
  expect(request).toHaveBeenCalledWith(['data-p1'], 'oil');
  await act(async () => release(answer));
  await expect(pending()).resolves.toEqual(answer);
  expect(result.current.running).toBe(false);
  // A queued request would store the photos and send them later.
  expect(client.getMutationCache().getAll()).toHaveLength(0);
});

test('cancel drops a late answer', async () => {
  const { result, pending } = await start();
  await act(async () => result.current.cancel());
  expect(result.current.running).toBe(false);
  await act(async () => release(answer));
  await expect(pending()).resolves.toBeNull();
});

test('cancelling while the photos are read sends nothing', async () => {
  let finishRead!: (data: string) => void;
  read.mockImplementation(() => new Promise((resolve) => (finishRead = resolve)));
  const { result, pending } = await start();
  await act(async () => result.current.cancel());
  await act(async () => finishRead('data'));
  await expect(pending()).resolves.toBeNull();
  expect(request).not.toHaveBeenCalled();
});

test('leaving the screen drops the answer', async () => {
  const { unmount, pending } = await start();
  await unmount();
  release(answer);
  await expect(pending()).resolves.toBeNull();
});

test('a photo that cannot be read is an unusable request', async () => {
  read.mockRejectedValue(new Error('gone'));
  const { pending } = await start();
  await expect(pending()).resolves.toEqual({ ok: false, reason: 'invalid_request' });
  expect(request).not.toHaveBeenCalled();
});
