import type { FoodItem } from '@/modules/food/types';

export const MAX_ITEMS = 30;
export const MAX_NOTE = 500;
const MAX_TEXT = 80;

/** One food as typed. `original` is what it started from, so an untouched estimate stays marked as one. */
export type ItemDraft = {
  id: string;
  name: string;
  portion: string;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  original: FoodItem | null;
  /** Set while the food is shown as a multiple of `base`, the values it had at 1×. */
  scale?: { times: Portion; base: Scaled };
};

export const PORTIONS = [0.5, 1, 1.5, 2] as const;
export type Portion = (typeof PORTIONS)[number];
export const PORTION_LABEL: Record<Portion, string> = { 0.5: '½×', 1: '1×', 1.5: '1½×', 2: '2×' };

type Scaled = Pick<ItemDraft, 'portion' | 'kcal' | 'proteinG' | 'carbsG' | 'fatG'>;

export const portionOf = (draft: ItemDraft): Portion => draft.scale?.times ?? 1;

const scaledPortion = (portion: string, times: Portion) =>
  times === 1 || portion === '' ? portion : `${PORTION_LABEL[times].slice(0, -1)} × ${portion}`.slice(0, MAX_TEXT);

/** The food as a multiple of what it was at 1×. A value that is empty or not a number stays as it is. */
export function scaleDraft(draft: ItemDraft, times: Portion): ItemDraft {
  const { portion, kcal, proteinG, carbsG, fatG } = draft;
  const base = draft.scale?.base ?? { portion, kcal, proteinG, carbsG, fatG };
  const multiply = (value: string) => {
    const number = amount(value, Number.MAX_SAFE_INTEGER);
    return number === null || number === undefined ? value : String(Math.round(number * times));
  };
  return {
    ...draft,
    // A portion the user has typed over is theirs.
    portion: portion === scaledPortion(base.portion, portionOf(draft)) ? scaledPortion(base.portion, times) : portion,
    kcal: multiply(base.kcal),
    proteinG: multiply(base.proteinG),
    carbsG: multiply(base.carbsG),
    fatG: multiply(base.fatG),
    scale: { times, base },
  };
}

/** A change by hand. Typed numbers are what later portions are a multiple of. */
export function editDraft(draft: ItemDraft, changes: Partial<ItemDraft>): ItemDraft {
  const numbers = ['kcal', 'proteinG', 'carbsG', 'fatG'].some((key) => key in changes);
  return { ...draft, ...changes, scale: numbers ? undefined : draft.scale };
}

const text = (value: number | null) => (value === null ? '' : String(value));

export const emptyDraft = (id: string): ItemDraft => ({
  id,
  name: '',
  portion: '',
  kcal: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  original: null,
});

export const draftOf = (item: FoodItem): ItemDraft => ({
  id: item.id,
  name: item.name,
  portion: item.portion,
  kcal: text(item.kcal),
  proteinG: text(item.proteinG),
  carbsG: text(item.carbsG),
  fatG: text(item.fatG),
  original: item,
});

// "1,200" or "1.200" is twelve hundred, not one point two.
const THOUSANDS = /^[1-9]\d{0,2}[.,]\d{3}$/;

/** A whole number, null when empty, or undefined when it is not a number in range. */
export function amount(value: string, max: number): number | null | undefined {
  const typed = value.trim();
  const cleaned = THOUSANDS.test(typed) ? typed.replace(/[.,]/, '') : typed.replace(',', '.');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined;
  const rounded = Math.round(Number(cleaned));
  return rounded <= max ? rounded : undefined;
}

export type DraftResult = { ok: true; items: FoodItem[] } | { ok: false; id: string | null; message: string };

/** Turns the form into foods, or names the first food that has a problem. */
export function readDrafts(drafts: readonly ItemDraft[]): DraftResult {
  if (drafts.length === 0) return { ok: false, id: null, message: 'Add at least one food.' };
  if (drafts.length > MAX_ITEMS) return { ok: false, id: null, message: `A meal can have at most ${MAX_ITEMS} foods.` };
  const items: FoodItem[] = [];
  for (const draft of drafts) {
    const problem = (message: string): DraftResult => ({ ok: false, id: draft.id, message });
    const name = draft.name.trim();
    const portion = draft.portion.trim();
    if (name === '') return problem('Enter a name.');
    if (name.length > MAX_TEXT || portion.length > MAX_TEXT) return problem(`Use at most ${MAX_TEXT} characters.`);
    const kcal = amount(draft.kcal, 10_000);
    if (kcal === null || kcal === undefined) return problem('Enter calories from 0 to 10,000.');
    const [proteinG, carbsG, fatG] = [draft.proteinG, draft.carbsG, draft.fatG].map((value) => amount(value, 1000));
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) return problem('Grams must be from 0 to 1,000, or empty.');
    const was = draft.original;
    // A portion of an estimate is still the model's numbers.
    const base = draft.scale?.base ?? draft;
    const isEstimate =
      was !== null &&
      was.isEstimate &&
      was.kcal === amount(base.kcal, 10_000) &&
      was.proteinG === amount(base.proteinG, 1000) &&
      was.carbsG === amount(base.carbsG, 1000) &&
      was.fatG === amount(base.fatG, 1000);
    items.push({ id: draft.id, name, portion, kcal, proteinG, carbsG, fatG, isEstimate });
  }
  return { ok: true, items };
}
