import { CURRENCIES, DEFAULT_CURRENCY, currencyOf } from '@/core/money/currencies';
import { MAX_MINOR, amountText, formatMoney, readAmount } from '@/core/money/amount';

describe('currencies', () => {
  test('SGD is first and the default, and no code or symbol repeats', () => {
    expect(CURRENCIES[0].code).toBe(DEFAULT_CURRENCY);
    expect(DEFAULT_CURRENCY).toBe('SGD');
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length);
    expect(new Set(CURRENCIES.map((c) => c.symbol)).size).toBe(CURRENCIES.length);
    expect(['SGD', 'USD', 'MYR', 'JPY', 'KWD'].map((c) => [currencyOf(c).symbol, currencyOf(c).digits])).toEqual([
      ['S$', 2],
      ['US$', 2],
      ['RM', 2],
      ['¥', 0],
      ['KD', 3],
    ]);
  });

  test('an unknown code is its own symbol, with 2 digits', () => {
    expect(currencyOf('XTS')).toEqual({ code: 'XTS', name: 'XTS', symbol: 'XTS', digits: 2 });
  });
});

describe('readAmount', () => {
  test.each([
    ['1,200', 'SGD', 120000],
    ['1.200', 'SGD', 120000],
    ['1.200', 'KWD', 1200],
    ['1,200', 'KWD', 1200],
    ['12.5', 'SGD', 1250],
    ['12,50', 'SGD', 1250],
    ['1,234.50', 'SGD', 123450],
    ['1.234,50', 'SGD', 123450],
    ['1,234,567', 'SGD', 123456700],
    ['1,234.567', 'KWD', 1234567],
    ['1,200', 'JPY', 1200],
    ['.50', 'SGD', 50],
    ['0.500', 'KWD', 500],
    ['12.', 'SGD', 1200],
    [' 007 ', 'SGD', 700],
    ['9999999999.99', 'SGD', MAX_MINOR],
  ])('reads %j in %s as %d', (text, code, minor) => {
    expect(readAmount(text, code)).toBe(minor);
  });

  test('nothing typed is null', () => {
    expect(readAmount('', 'SGD')).toBeNull();
    expect(readAmount('  ', 'SGD')).toBeNull();
  });

  test.each([
    ['0', 'SGD'],
    ['0.00', 'SGD'],
    // A group of thousands cannot start with zero.
    ['0.500', 'SGD'],
    ['0,125', 'SGD'],
    ['00.500', 'SGD'],
    ['0.500', 'JPY'],
    ['.', 'SGD'],
    ['-5', 'SGD'],
    ['abc', 'SGD'],
    ['1e3', 'SGD'],
    ['1 200', 'SGD'],
    ['5.5555', 'SGD'],
    ['12.5', 'JPY'],
    ['1,23,456', 'SGD'],
    ['1.234.50', 'SGD'],
    ['1,234.567.890', 'SGD'],
    // Three digits follow the last separator, so it reads as the decimal point, which the first one then cannot be.
    ['1,234,567', 'KWD'],
    ['10000000000', 'SGD'],
    ['99999999999999999999', 'JPY'],
  ])('refuses %j in %s', (text, code) => {
    expect(readAmount(text, code)).toBeUndefined();
  });
});

describe('amountText', () => {
  test('shows minor digits only when they are not zero, without grouping', () => {
    expect(amountText(950, 'SGD')).toBe('9.50');
    expect(amountText(900, 'SGD')).toBe('9');
    expect(amountText(5, 'SGD')).toBe('0.05');
    expect(amountText(123456, 'SGD')).toBe('1234.56');
    expect(amountText(1200, 'JPY')).toBe('1200');
    expect(amountText(1200, 'KWD')).toBe('1.200');
  });

  test('is read back as the same amount', () => {
    for (const code of ['SGD', 'JPY', 'KWD']) {
      for (const minor of [1, 10, 999, 1000, 1200, 123456, MAX_MINOR]) {
        expect(readAmount(amountText(minor, code), code)).toBe(minor);
      }
    }
  });
});

describe('formatMoney', () => {
  test.each([
    [124000, 'SGD', 'S$1,240'],
    [950, 'SGD', 'S$9.50'],
    [950, 'MYR', 'RM 9.50'],
    [0, 'SGD', 'S$0'],
    [-22490, 'SGD', '-S$224.90'],
    [1234567, 'JPY', '¥1,234,567'],
    [1234567, 'KWD', 'KD 1,234.567'],
    [500, 'XTS', 'XTS 5'],
  ])('%d %s is %s', (minor, code, text) => {
    expect(formatMoney(minor, code)).toBe(text);
  });
});
