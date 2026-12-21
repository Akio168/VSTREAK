import { formatInputWeight, formatWeight, fromKg, parseWeightInput, toKg } from '@/core/units';
import * as gymUnits from '@/modules/gym/units';

test('the core helpers convert and format like the gym ones always did', () => {
  expect(toKg(135, 'lb')).toBe(61.235);
  expect(toKg(1000, 'lb')).toBe(453.592);
  expect(fromKg(100, 'kg')).toBe(100);
  expect(formatWeight(102.5, 'kg')).toBe('102.5 kg');
  expect(formatWeight(61.235, 'lb')).toBe('135 lb');
  expect(formatInputWeight(100, 'kg')).toBe('100');
  expect(parseWeightInput('82,5', 'kg')).toBe(82.5);
  expect(parseWeightInput('abc', 'kg')).toBeNull();
});

test('the gym module re-exports the same functions', () => {
  expect(gymUnits.toKg).toBe(toKg);
  expect(gymUnits.formatWeight).toBe(formatWeight);
  expect(gymUnits.parseWeightInput).toBe(parseWeightInput);
});
