import { renderHook, waitFor } from '@testing-library/react-native';
import { supabase } from '@/core/supabase/client';
import { useMeals } from '@/modules/food/hooks/useMeals';
import { useFoodDay } from '@/modules/food/hooks/useFoodDay';
import { setup } from '@/modules/food/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'Asia/Kolkata' } }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const range = jest.fn();
const query = { select: jest.fn(), is: jest.fn(), gte: jest.fn(), order: jest.fn(), range };
// 01:30 on the 22nd in Kolkata, still the 21st in UTC.
const now = () => new Date('2026-12-21T20:00:00Z');

const row = (id: string, localDate: string, kcal: number) => ({
  id,
  eaten_at: `${localDate}T07:00:00Z`,
  local_date: localDate,
  note: '',
  food_items: [
    { id: `${id}-i`, position: 0, name: 'Rice', portion: '', kcal, protein_g: null, carbs_g: 1, fat_g: 1, is_estimate: true, deleted_at: null },
  ],
  food_photos: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const step of [query.select, query.is, query.gte, query.order]) step.mockReturnValue(query);
  range.mockResolvedValue({ data: [row('a', '2026-11-23', 100), row('b', '2026-12-22', 300)], error: null });
  (supabase.from as jest.Mock).mockReturnValue(query);
});

test('asks for the meals of the last 30 days, oldest first', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useMeals({ now }), { wrapper });
  await waitFor(() => expect(result.current.data).toHaveLength(2));
  expect(supabase.from).toHaveBeenCalledWith('food_meals');
  expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  expect(query.gte).toHaveBeenCalledWith('local_date', '2026-11-23');
  expect(query.order.mock.calls.map((c) => c[0])).toEqual(['eaten_at', 'id']);
});

test('leaves out a cached meal that has become older than 30 days', async () => {
  const { wrapper } = setup();
  range.mockResolvedValue({ data: [row('old', '2026-11-22', 1), row('b', '2026-12-22', 300)], error: null });
  const { result } = await renderHook(() => useMeals({ now }), { wrapper });
  await waitFor(() => expect(result.current.data?.map((m) => m.id)).toEqual(['b']));
});

test("the day is null while loading, then today's meals and totals", async () => {
  let release!: (value: unknown) => void;
  range.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
  const { wrapper } = setup();
  const { result } = await renderHook(() => useFoodDay({ now }), { wrapper });
  expect(result.current).toBeNull();
  release({ data: [row('a', '2026-11-23', 100), row('b', '2026-12-22', 300)], error: null });
  await waitFor(() => expect(result.current).not.toBeNull());
  expect(result.current?.today).toBe('2026-12-22');
  expect(result.current?.meals.map((m) => m.id)).toEqual(['b']);
  expect(result.current?.totals).toMatchObject({ kcal: 300, incomplete: ['proteinG'], isEstimate: true });
});
