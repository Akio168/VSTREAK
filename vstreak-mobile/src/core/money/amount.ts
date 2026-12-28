import { currencyOf } from '@/core/money/currencies';

// Amounts are whole minor units. They are read from and written as text, never through a decimal number.

/** The database's limit. JavaScript holds it exactly. */
export const MAX_MINOR = 999_999_999_999;

// Digits alone, or groups of three after a first one that does not start with zero, always with the same separator.
const WHOLE = /^(?:\d*|[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*)$/;

/** The typed amount in minor units. Null when nothing is typed, undefined when it is not a positive amount within the limit. */
export function readAmount(text: string, code: string): number | null | undefined {
  const typed = text.trim();
  if (typed === '') return null;
  const { digits } = currencyOf(code);
  // The last separator is the decimal point if no more digits follow it than the currency has.
  const last = Math.max(typed.lastIndexOf('.'), typed.lastIndexOf(','));
  const isDecimal = last >= 0 && typed.length - last - 1 <= digits;
  const whole = isDecimal ? typed.slice(0, last) : typed;
  const fraction = isDecimal ? typed.slice(last + 1) : '';
  const grouping = WHOLE.exec(whole);
  if (!grouping || !/^\d*$/.test(fraction) || (isDecimal && grouping[1] === typed[last])) return undefined;
  const minor = Number(whole.replace(/[.,]/g, '') + fraction.padEnd(digits, '0'));
  return minor > 0 && minor <= MAX_MINOR ? minor : undefined;
}

/** The whole units and the minor digits of an amount that is not negative. The minor digits are empty when they are zero. */
function parts(minor: number, digits: number): [string, string] {
  const all = String(minor).padStart(digits + 1, '0');
  const whole = all.slice(0, all.length - digits);
  const fraction = all.slice(all.length - digits);
  return [whole, /^0*$/.test(fraction) ? '' : `.${fraction}`];
}

/** For a text field, without symbol or grouping: "9.50". */
export function amountText(minor: number, code: string): string {
  return parts(minor, currencyOf(code).digits).join('');
}

/** For reading: "S$1,240", "RM 9.50". */
export function formatMoney(minor: number, code: string): string {
  const { symbol, digits } = currencyOf(code);
  const [whole, fraction] = parts(Math.abs(minor), digits);
  const space = /[A-Za-z]$/.test(symbol) ? ' ' : '';
  return `${minor < 0 ? '-' : ''}${symbol}${space}${whole.replace(/\B(?=(\d{3})+$)/g, ',')}${fraction}`;
}
