import { progressOf, totalsOf } from '@/modules/food/totals';
import type { FoodItem } from '@/modules/food/types';

const item = (over: Partial<FoodItem> = {}): FoodItem => ({
  id: 'i',
  name: 'Rice',
  portion: '',
  kcal: 200,
  proteinG: 4,
  carbsG: 45,
  fatG: 1,
  isEstimate: false,
  ...over,
});

test('an empty list is all zeros, complete and not estimated', () => {
  expect(totalsOf([])).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, incomplete: [], isEstimate: false });
});

test('adds up the foods', () => {
  expect(totalsOf([item(), item({ kcal: 300, proteinG: 20, carbsG: 0, fatG: 10 })])).toEqual({
    kcal: 500,
    proteinG: 24,
    carbsG: 45,
    fatG: 11,
    incomplete: [],
    isEstimate: false,
  });
});

test('a missing nutrient is left out of the sum and named as incomplete', () => {
  const totals = totalsOf([item(), item({ proteinG: null, fatG: null })]);
  expect(totals).toMatchObject({ proteinG: 4, carbsG: 90, fatG: 1, incomplete: ['proteinG', 'fatG'] });
});

test('a known zero is not incomplete', () => {
  expect(totalsOf([item({ proteinG: 0 })]).incomplete).toEqual([]);
});

test('one estimated food marks the total', () => {
  expect(totalsOf([item(), item({ isEstimate: true })]).isEstimate).toBe(true);
});

test.each([
  ['under', 500, { fraction: 0.25, left: 1500, over: 0 }],
  ['exactly at', 2000, { fraction: 1, left: 0, over: 0 }],
  ['over', 2500, { fraction: 1, left: 0, over: 500 }],
])('progress %s the target', (_name, eaten, expected) => {
  expect(progressOf(eaten, 2000)).toEqual(expected);
});
