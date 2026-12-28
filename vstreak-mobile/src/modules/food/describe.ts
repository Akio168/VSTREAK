import { grouped } from '@/ui/format';
import type { FoodItem } from '@/modules/food/types';

type Macros = Pick<FoodItem, 'proteinG' | 'carbsG' | 'fatG'>;

const short = (grams: number | null) => (grams === null ? '–' : `${grouped(grams)} g`);
const spoken = (grams: number | null) => (grams === null ? 'not known' : `${grouped(grams)} grams`);

export const macroLine = (m: Macros) => `Protein ${short(m.proteinG)} · Carbs ${short(m.carbsG)} · Fat ${short(m.fatG)}`;
export const spokenMacros = (m: Macros) => `Protein ${spoken(m.proteinG)}, carbs ${spoken(m.carbsG)}, fat ${spoken(m.fatG)}`;

/** A meal has no name of its own, so it is called by its foods. */
export function mealName(items: readonly FoodItem[]): string {
  const names = items.map(({ name }, index) =>
    // "Coffee" becomes "coffee" in the middle of the line, while "BLT" stays.
    index > 0 && /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name,
  );
  return names.join(', ') || 'Meal';
}

/** The time of day, written the way the phone writes times. */
export function mealTime(eatenAt: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(eatenAt));
}
