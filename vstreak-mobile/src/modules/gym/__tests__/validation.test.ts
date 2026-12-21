import { validateSetInput } from '@/modules/gym/validation';

const REPS_MSG = 'Reps must be a whole number from 1 to 100.';

test('accepts a normal weighted set', () => {
  expect(validateSetInput('weighted', 100, 5)).toBeNull();
});

test('weighted sets need a weight above 0 and at most 1000 kg', () => {
  expect(validateSetInput('weighted', null, 5)).toBe('Enter a weight above 0.');
  expect(validateSetInput('weighted', 0, 5)).toBe('Enter a weight above 0.');
  expect(validateSetInput('weighted', 1000, 5)).toBeNull();
  expect(validateSetInput('weighted', 1000.001, 5)).toBe('Weight can be at most 1000 kg.');
});

test('bodyweight sets allow no added weight or 0 to 500 kg', () => {
  expect(validateSetInput('bodyweight', null, 10)).toBeNull();
  expect(validateSetInput('bodyweight', 0, 10)).toBeNull();
  expect(validateSetInput('bodyweight', 500, 10)).toBeNull();
  expect(validateSetInput('bodyweight', 500.5, 10)).toBe('Added weight must be between 0 and 500 kg.');
  expect(validateSetInput('bodyweight', -1, 10)).toBe('Added weight must be between 0 and 500 kg.');
});

test('reps must be a whole number from 1 to 100', () => {
  expect(validateSetInput('weighted', 100, null)).toBe(REPS_MSG);
  expect(validateSetInput('weighted', 100, 0)).toBe(REPS_MSG);
  expect(validateSetInput('weighted', 100, 101)).toBe(REPS_MSG);
  expect(validateSetInput('weighted', 100, 2.5)).toBe(REPS_MSG);
  expect(validateSetInput('weighted', 100, 1)).toBeNull();
  expect(validateSetInput('weighted', 100, 100)).toBeNull();
});

test('the weight message wins when both are wrong', () => {
  expect(validateSetInput('weighted', 0, 0)).toBe('Enter a weight above 0.');
});
