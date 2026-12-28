import { copyOf, suggestMeals } from '@/modules/food/suggest';
import { item, meal } from '@/modules/food/testing';
import type { Meal } from '@/modules/food/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

const TODAY = '2026-12-21';
const targets = { kcalTarget: 2000, proteinTargetG: 100 };
const past = (id: string, name: string, kcal: number, proteinG: number | null, day = '18'): Meal =>
  meal(id, {
    localDate: `2026-12-${day}`,
    eatenAt: `2026-12-${day}T08:00:00.000Z`,
    items: [item(`${id}-a`, { name, kcal, proteinG })],
  });
const ids = (history: Meal[], settings = targets) =>
  suggestMeals(history, TODAY, settings).suggestions.map((s) => s.meal.id);

test('works out what is left today from the targets and today’s meals', () => {
  const { left } = suggestMeals([past('a', 'Old', 900, 50), past('t', 'Lunch', 700, 30, '21')], TODAY, targets);
  expect(left).toEqual({ kcal: 1300, over: 0, protein: { grams: 70, atMost: false } });
});

test('says how far over the day is, and never goes below zero', () => {
  const { left } = suggestMeals([past('t', 'Feast', 2300, 150, '21')], TODAY, targets);
  expect(left).toEqual({ kcal: 0, over: 300, protein: { grams: 0, atMost: false } });
});

test('leaves protein out without a protein target', () => {
  const { left, suggestions } = suggestMeals([past('a', 'Eggs', 200, 15)], TODAY, { kcalTarget: 2000, proteinTargetG: null });
  expect(left.protein).toBeNull();
  expect(suggestions[0].proteinAfter).toBeNull();
});

test('protein that is not known is never counted as zero', () => {
  const none = suggestMeals([past('t', 'Soup', 300, null, '21')], TODAY, targets);
  expect(none.left.protein).toEqual({ grams: null, atMost: false });
  expect(none.suggestions[0].proteinAfter).toEqual({ grams: null, atMost: false });
  expect(none.suggestions[0].protein).toBeNull();

  const partly = meal('p', { items: [item('a', { proteinG: 20 }), item('b', { proteinG: null })] });
  const result = suggestMeals([partly], TODAY, targets);
  expect(result.left.protein).toEqual({ grams: 80, atMost: true });
  expect(result.suggestions[0]).toMatchObject({ protein: 20, partial: true, proteinAfter: { grams: 60, atMost: true } });
});

test('offers only meals that fit, an exact fit included, and shows what would be left', () => {
  const history = [past('big', 'Pizza', 2001, 90), past('exact', 'Thali', 2000, 60)];
  const { suggestions } = suggestMeals(history, TODAY, targets);
  expect(suggestions).toHaveLength(1);
  expect(suggestions[0]).toMatchObject({ kcal: 2000, protein: 60, kcalAfter: 0, proteinAfter: { grams: 40, atMost: false } });
});

test('orders by protein per calorie, unknown protein last, and keeps three', () => {
  const history = [
    past('rice', 'Rice', 400, 8),
    past('unknown', 'Stew', 100, null),
    past('chicken', 'Chicken', 300, 50),
    past('eggs', 'Eggs', 200, 15),
  ];
  expect(ids(history)).toEqual(['chicken', 'eggs', 'rice']);
  expect(ids(history.slice(0, 2))).toEqual(['rice', 'unknown']);
});

test('shows the same meal once: the latest one that fits', () => {
  const history = [
    meal('old', { eatenAt: '2026-12-17T08:00:00.000Z', localDate: '2026-12-17', items: [item('a', { name: 'Dal' }), item('b', { name: 'rice' })] }),
    meal('new', { eatenAt: '2026-12-19T08:00:00.000Z', localDate: '2026-12-19', items: [item('c', { name: 'Rice ' }), item('d', { name: 'dal' })] }),
    meal('huge', { eatenAt: '2026-12-20T08:00:00.000Z', localDate: '2026-12-20', items: [item('e', { name: 'Rice', kcal: 5000 }), item('f', { name: 'Dal' })] }),
  ];
  expect(ids(history)).toEqual(['new']);
  expect(suggestMeals(history, TODAY, targets).known).toBe(1);
});

test('ignores meals with no food or no calories', () => {
  const history = [meal('empty', { items: [] }), past('water', 'Water', 0, 0)];
  expect(suggestMeals(history, TODAY, targets)).toMatchObject({ known: 0, suggestions: [] });
});

test('a copy has its own food ids, no photos, and leaves the original alone', () => {
  const source = meal('m', { note: 'oil', photos: [{ id: 'p' }], items: [item('a', { isEstimate: true, proteinG: null }), item('b')] });
  const before = JSON.stringify(source);
  const copy = copyOf(source);
  expect(copy.note).toBe('oil');
  expect(copy.photos).toEqual([]);
  expect(copy.items.map((i) => i.id)).not.toContain('a');
  expect(new Set(copy.items.map((i) => i.id)).size).toBe(2);
  expect(copy.items[0]).toMatchObject({ name: 'Rice', portion: '1 bowl', kcal: 200, proteinG: null, isEstimate: true });
  expect(JSON.stringify(source)).toBe(before);
});
