import { suggestTargets, validateTargets } from '@/modules/food/targets';

test('suggests from the bodyweight', () => {
  expect(suggestTargets(75)).toEqual({ kcalTarget: 2250, proteinTargetG: 120 });
});

test('rounds calories to 50 and protein to 5', () => {
  expect(suggestTargets(71)).toEqual({ kcalTarget: 2150, proteinTargetG: 115 });
});

test.each([
  [30, { kcalTarget: 1500, proteinTargetG: 50 }],
  [200, { kcalTarget: 3500, proteinTargetG: 200 }],
])('keeps %d kg within the limits', (kg, expected) => {
  expect(suggestTargets(kg)).toEqual(expected);
});

test('40 kg is kept at the lowest calorie suggestion', () => {
  expect(suggestTargets(40)).toEqual({ kcalTarget: 1500, proteinTargetG: 65 });
});

test.each([
  [null, null],
  [800, 10],
  [10_000, 500],
  [2000, null],
  [null, 120],
])('allows %p kcal and %p g', (kcal, protein) => {
  expect(validateTargets(kcal, protein)).toBeNull();
});

test.each([799, 10_001, 2000.5, Number.NaN])('refuses %p kcal', (kcal) => {
  expect(validateTargets(kcal, null)).toBe('Daily calories must be between 800 and 10,000.');
});

test.each([9, 501, 100.5, Number.NaN])('refuses %p g of protein', (protein) => {
  expect(validateTargets(null, protein)).toBe('Daily protein must be between 10 and 500 g.');
});
