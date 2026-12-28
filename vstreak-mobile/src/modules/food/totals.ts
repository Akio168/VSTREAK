import type { FoodItem } from '@/modules/food/types';

export type Nutrient = 'proteinG' | 'carbsG' | 'fatG';
export type Totals = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Nutrients that at least one food has no value for, so their total is too low. */
  incomplete: Nutrient[];
  isEstimate: boolean;
};

const NUTRIENTS: readonly Nutrient[] = ['proteinG', 'carbsG', 'fatG'];

export function totalsOf(items: readonly FoodItem[]): Totals {
  const sum = (key: Nutrient) => items.reduce((total, item) => total + (item[key] ?? 0), 0);
  return {
    kcal: items.reduce((total, item) => total + item.kcal, 0),
    proteinG: sum('proteinG'),
    carbsG: sum('carbsG'),
    fatG: sum('fatG'),
    incomplete: NUTRIENTS.filter((key) => items.some((item) => item[key] === null)),
    isEstimate: items.some((item) => item.isEstimate),
  };
}

export type Progress = { fraction: number; left: number; over: number };

/** `fraction` is for the bar and stops at 1. */
export function progressOf(eaten: number, target: number): Progress {
  return { fraction: Math.min(1, eaten / target), left: Math.max(0, target - eaten), over: Math.max(0, eaten - target) };
}
