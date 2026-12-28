import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { profileKey } from '@/core/profile/keys';
import { useUpdateProfile } from '@/core/profile/useUpdateProfile';
import { supabase } from '@/core/supabase/client';
import type { Profile } from '@/core/profile/profile';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const profile: Profile = {
  id: 'u1',
  display_name: null,
  timezone: 'UTC',
  date_of_birth: null,
  gender: null,
  height_cm: null,
  weight_unit: 'kg',
  currency: 'SGD',
};

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null, status: 201 });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

function setup(cache?: Profile) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  if (cache) client.setQueryData(profileKey('u1'), cache);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

test('writes only the changed columns plus the id, and updates a loaded profile cache', async () => {
  const { wrapper, client } = setup(profile);
  const { result } = await renderHook(() => useUpdateProfile(), { wrapper });
  await act(async () => {
    result.current({ height_cm: 180 });
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  expect(from).toHaveBeenCalledWith('profiles');
  expect(upsert.mock.calls[0][0]).toEqual({ id: 'u1', height_cm: 180 });
  expect(client.getQueryData<Profile>(profileKey('u1'))).toMatchObject({ height_cm: 180, weight_unit: 'kg' });
});

test('writes the currency', async () => {
  const { wrapper, client } = setup(profile);
  const { result } = await renderHook(() => useUpdateProfile(), { wrapper });
  await act(async () => {
    result.current({ currency: 'MYR' });
    await flush();
  });
  expect(upsert.mock.calls[0][0]).toEqual({ id: 'u1', currency: 'MYR' });
  expect(client.getQueryData<Profile>(profileKey('u1'))).toMatchObject({ currency: 'MYR' });
});

test('does not create a partial profile cache when the profile has not loaded', async () => {
  const { wrapper, client } = setup(undefined);
  const { result } = await renderHook(() => useUpdateProfile(), { wrapper });
  await act(async () => {
    result.current({ weight_unit: 'lb' });
    await flush();
  });
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(upsert.mock.calls[0][0]).toEqual({ id: 'u1', weight_unit: 'lb' });
  expect(client.getQueryData(profileKey('u1'))).toBeUndefined();
});
