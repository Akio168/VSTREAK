export type FoodItem = {
  id: string;
  name: string;
  portion: string;
  kcal: number;
  /** Whole grams. Null means not known, which is not the same as zero. */
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  /** True while the numbers are the model's own. */
  isEstimate: boolean;
};

export type FoodPhoto = { id: string };

export type Meal = {
  id: string;
  /** ISO timestamp. */
  eatenAt: string;
  /** The date of `eatenAt` in the profile time zone. */
  localDate: string;
  note: string;
  items: FoodItem[];
  photos: FoodPhoto[];
};

export type FoodSettings = { kcalTarget: number | null; proteinTargetG: number | null; photoConsentAt: string | null };
