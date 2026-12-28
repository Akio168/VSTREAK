import { MAX_MINOR, formatMoney, readAmount } from '@/core/money/amount';
import { currencyOf } from '@/core/money/currencies';

/** What to say under an amount that cannot be read. Nothing while "0." may still become an amount. */
export function typedAmountProblem(text: string, currency: string): string | null {
  if (readAmount(text, currency) !== undefined) return null;
  const typed = text.trim();
  const { digits } = currencyOf(currency);
  const decimals = /^\d*[.,](\d*)$/.exec(typed)?.[1].length ?? 0;
  if (decimals > digits) return digits === 0 ? 'Enter a whole number.' : `Use at most ${digits} decimal places.`;
  if (/^0*[.,]?0*$/.test(typed)) return null;
  return `Enter an amount above zero and no more than ${formatMoney(MAX_MINOR, currency)}.`;
}
