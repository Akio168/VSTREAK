import { DEFAULT_CURRENCY } from '@/core/money/currencies';
import { useProfile } from '@/core/profile/profile';

/** The currency new amounts are entered in. A profile cached before the setting existed has none. */
export function useCurrency(): string {
  const { data: profile } = useProfile();
  return profile?.currency ?? DEFAULT_CURRENCY;
}
