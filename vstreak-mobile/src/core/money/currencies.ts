export type Currency = { code: string; name: string; symbol: string; digits: 0 | 2 | 3 };

const currency = (code: string, name: string, symbol: string, digits: Currency['digits'] = 2): Currency => ({
  code,
  name,
  symbol,
  digits,
});

/** In the order the currency list shows them. */
export const CURRENCIES: readonly Currency[] = [
  currency('SGD', 'Singapore dollar', 'S$'),
  currency('MYR', 'Malaysian ringgit', 'RM'),
  currency('USD', 'US dollar', 'US$'),
  currency('EUR', 'Euro', '€'),
  currency('GBP', 'British pound', '£'),
  currency('AUD', 'Australian dollar', 'A$'),
  currency('JPY', 'Japanese yen', '¥', 0),
  currency('IDR', 'Indonesian rupiah', 'Rp'),
  currency('CNY', 'Chinese yuan', 'CN¥'),
  currency('HKD', 'Hong Kong dollar', 'HK$'),
  currency('THB', 'Thai baht', '฿'),
  currency('INR', 'Indian rupee', '₹'),
  currency('KRW', 'South Korean won', '₩', 0),
  currency('PHP', 'Philippine peso', '₱'),
  currency('KWD', 'Kuwaiti dinar', 'KD', 3),
];

export const DEFAULT_CURRENCY = 'SGD';

/** A code the list does not have is shown as itself. */
export const currencyOf = (code: string): Currency => CURRENCIES.find((c) => c.code === code) ?? currency(code, code, code);
