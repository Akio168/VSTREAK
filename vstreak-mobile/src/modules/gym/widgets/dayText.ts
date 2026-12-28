import type { WeekDay } from '@/modules/gym/week';
import { muscleGroupLabel } from '@/ui/bodyGroups';

export const trained = (day: WeekDay) => day.workingSets > 0 || day.durationMs > 0;
export const setCount = (sets: number) => `${sets} ${sets === 1 ? 'set' : 'sets'}`;

export function duration(ms: number): string | null {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function sentence(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "Chest and upper back". Empty when no set could be assigned to a muscle. */
export const groupNames = (day: WeekDay) =>
  sentence(day.topGroups.map((g, i) => (i === 0 ? muscleGroupLabel(g) : muscleGroupLabel(g).toLowerCase())));
