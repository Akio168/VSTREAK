import { localDateString, resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { useNow } from '@/core/useNow';

export type ClockOptions = { now?: () => Date };

/**
 * The current minute, and today's date in the profile time zone (null until the profile has loaded).
 * The clock is read again each minute and on focus, so a screen left open moves on at midnight.
 */
export function useToday(options?: ClockOptions): { today: string | null; nowMs: number } {
  const tick = useNow(60_000);
  const { data: profile } = useProfile();
  const now = options?.now?.() ?? tick;
  return {
    today: profile === undefined ? null : localDateString(now, resolveTimeZone(profile.timezone)),
    nowMs: now.getTime(),
  };
}
