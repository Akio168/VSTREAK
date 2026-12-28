import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { supabase } from '@/core/supabase/client';
import { foodKeys } from '@/modules/food/keys';
import { useFoodSettings, useFoodSettingsActions } from '@/modules/food/hooks/useFoodSettings';
import { flush, setup } from '@/modules/food/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));

const maybeSingle = jest.fn();
const eq = jest.fn(() => ({ maybeSingle }));
const upsert = jest.fn();
const now = () => new Date('2026-12-21T08:00:00Z');
const loaded = { kcalTarget: 2000, proteinTargetG: 100, photoConsentAt: '2026-12-01T00:00:00Z' };

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  upsert.mockResolvedValue({ error: null, status: 201 });
  (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ eq }), upsert });
  onlineManager.setOnline(true);
});

async function start(cache?: typeof loaded) {
  const made = setup();
  if (cache) made.client.setQueryData(foodKeys.settings('u1'), cache);
  const { result } = await renderHook(() => useFoodSettingsActions({ now }), { wrapper: made.wrapper });
  return { ...made, actions: () => result.current };
}

test('no row yet gives three nulls', async () => {
  maybeSingle.mockResolvedValue({ data: null, error: null });
  const { wrapper } = setup();
  const { result } = await renderHook(() => useFoodSettings(), { wrapper });
  await waitFor(() => expect(result.current.data).toEqual({ kcalTarget: null, proteinTargetG: null, photoConsentAt: null }));
  expect(eq).toHaveBeenCalledWith('user_id', 'u1');
});

test('saving targets names only the target columns, and updates the cache', async () => {
  const { client, actions } = await start(loaded);
  await act(async () => {
    expect(actions().saveTargets(2200, null)).toEqual({ ok: true });
    await flush();
  });
  expect(upsert).toHaveBeenCalledWith({ user_id: 'u1', kcal_target: 2200, protein_target_g: null }, { onConflict: 'user_id' });
  expect(client.getQueryData(foodKeys.settings('u1'))).toEqual({ ...loaded, kcalTarget: 2200, proteinTargetG: null });
});

test.each([
  [true, '2026-12-21T08:00:00.000Z'],
  [false, null],
])('consent %s names only the consent column', async (agreed, at) => {
  const { client, actions } = await start(loaded);
  await act(async () => {
    actions().setPhotoConsent(agreed);
    await flush();
  });
  expect(upsert).toHaveBeenCalledWith({ user_id: 'u1', photo_consent_at: at }, { onConflict: 'user_id' });
  expect(client.getQueryData(foodKeys.settings('u1'))).toEqual({ ...loaded, photoConsentAt: at });
});

test('refuses a target out of range without writing', async () => {
  const { actions } = await start(loaded);
  expect(actions().saveTargets(100, null)).toEqual({ ok: false, message: 'Daily calories must be between 800 and 10,000.' });
  await act(async () => flush());
  expect(upsert).not.toHaveBeenCalled();
});

test('signed out, nothing is written', async () => {
  mockUser = undefined;
  const { actions } = await start();
  await act(async () => {
    expect(actions().saveTargets(2200, null)).toEqual({ ok: false, message: 'You are signed out. Sign in again to save your targets.' });
    actions().setPhotoConsent(true);
    await flush();
  });
  expect(upsert).not.toHaveBeenCalled();
});
