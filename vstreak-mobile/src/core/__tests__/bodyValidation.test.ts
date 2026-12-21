import { validateBodyweightKg, validateDateOfBirth, validateHeightCm } from '@/core/body/validation';

test.each([
  [50, null],
  [180, null],
  [260, null],
  [49.9, 'Height must be between 50 and 260 cm.'],
  [260.1, 'Height must be between 50 and 260 cm.'],
  [null, 'Height must be between 50 and 260 cm.'],
  [Number.NaN, 'Height must be between 50 and 260 cm.'],
])('validateHeightCm(%s)', (input, expected) => {
  expect(validateHeightCm(input)).toBe(expected);
});

test.each([
  [20, null],
  [80.5, null],
  [500, null],
  [19.99, 'Bodyweight must be between 20 and 500 kg.'],
  [500.01, 'Bodyweight must be between 20 and 500 kg.'],
  [null, 'Bodyweight must be between 20 and 500 kg.'],
])('validateBodyweightKg(%s)', (input, expected) => {
  expect(validateBodyweightKg(input)).toBe(expected);
});

const today = '2026-12-21';

test.each([
  ['1990-05-17', null],
  ['  1990-05-17 ', null],
  ['2026-12-21', null],
  ['1900-01-01', null],
  ['17/05/1990', 'Enter a date as YYYY-MM-DD.'],
  ['1990-5-17', 'Enter a date as YYYY-MM-DD.'],
  ['', 'Enter a date as YYYY-MM-DD.'],
  ['1990-02-30', 'Enter a real date.'],
  ['1990-13-01', 'Enter a real date.'],
  ['1899-12-31', 'Year must be 1900 or later.'],
  ['2026-12-22', 'Date of birth cannot be in the future.'],
])('validateDateOfBirth(%s)', (input, expected) => {
  expect(validateDateOfBirth(input, today)).toBe(expected);
});

test('leap days are real dates only in leap years', () => {
  expect(validateDateOfBirth('2000-02-29', today)).toBeNull();
  expect(validateDateOfBirth('2001-02-29', today)).toBe('Enter a real date.');
});
