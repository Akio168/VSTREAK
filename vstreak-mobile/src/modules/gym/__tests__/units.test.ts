import { formatInputWeight, formatWeight, fromKg, parseWeightInput, toKg } from '@/modules/gym/units';

test('toKg keeps kg and converts lb to 3 decimals', () => {
  expect(toKg(100, 'kg')).toBe(100);
  expect(toKg(135, 'lb')).toBe(61.235);
  expect(toKg(225, 'lb')).toBe(102.058);
  expect(toKg(1000, 'lb')).toBe(453.592);
});

test('fromKg converts back', () => {
  expect(fromKg(100, 'kg')).toBe(100);
  expect(fromKg(61.235, 'lb')).toBeCloseTo(135, 3);
});

test('formatWeight trims to at most one decimal and adds the unit', () => {
  expect(formatWeight(100, 'kg')).toBe('100 kg');
  expect(formatWeight(102.5, 'kg')).toBe('102.5 kg');
  expect(formatWeight(61.235, 'lb')).toBe('135 lb');
  expect(formatWeight(2.5, 'kg')).toBe('2.5 kg');
});

test('formatInputWeight gives a bare number for a text field', () => {
  expect(formatInputWeight(100, 'kg')).toBe('100');
  expect(formatInputWeight(61.235, 'lb')).toBe('135');
  expect(formatInputWeight(82.5, 'kg')).toBe('82.5');
});

test('parseWeightInput accepts digits with a dot or comma and converts to kg', () => {
  expect(parseWeightInput('82.5', 'kg')).toBe(82.5);
  expect(parseWeightInput('82,5', 'kg')).toBe(82.5);
  expect(parseWeightInput(' 135 ', 'lb')).toBe(61.235);
});

test('parseWeightInput rejects anything else', () => {
  expect(parseWeightInput('', 'kg')).toBeNull();
  expect(parseWeightInput('abc', 'kg')).toBeNull();
  expect(parseWeightInput('1e3', 'kg')).toBeNull();
  expect(parseWeightInput('-5', 'kg')).toBeNull();
  expect(parseWeightInput('5.', 'kg')).toBeNull();
});
