import { typedAmountProblem } from '@/modules/money/components/amountProblem';

test('names the problem with a typed amount for the currency', () => {
  expect(typedAmountProblem('', 'SGD')).toBeNull();
  expect(typedAmountProblem('0.', 'SGD')).toBeNull();
  expect(typedAmountProblem('1,200', 'SGD')).toBeNull();
  expect(typedAmountProblem('12.5555', 'SGD')).toBe('Use at most 2 decimal places.');
  expect(typedAmountProblem('12.5', 'JPY')).toBe('Enter a whole number.');
  expect(typedAmountProblem('99999999999999', 'SGD')).toBe('Enter an amount above zero and no more than S$9,999,999,999.99.');
});
