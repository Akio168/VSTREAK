export type EstimatedItem = { name: string; portion: string; kcal: number; proteinG: number; carbsG: number; fatG: number };

export const MAX_ITEMS = 20;
const MAX_TEXT = 80;
const MAX_KCAL = 5000;
const MAX_GRAMS = 500;

// Control characters, invisible ones that can reorder or hide text, halves of a surrogate pair and line separators.
const UNWANTED = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu;

const cleanText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const clean = value.replace(UNWANTED, ' ').replace(/\s+/g, ' ').trim();
  // Cut by character, as the database counts: half of a pair could not be saved.
  return Array.from(clean).slice(0, MAX_TEXT).join('').trim();
};

const amount = (value: unknown, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? Math.round(value) : null;

/**
 * Builds the result from the known fields only. One bad item rejects the whole answer, because leaving it out
 * would show a total that is too low. An empty list means that no food was seen.
 */
export function parseEstimate(text: string): EstimatedItem[] | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
  const result: EstimatedItem[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) return null;
    const raw = item as Record<string, unknown>;
    const name = cleanText(raw.name);
    const portion = cleanText(raw.portion);
    const kcal = amount(raw.kcal, MAX_KCAL);
    const proteinG = amount(raw.protein_g, MAX_GRAMS);
    const carbsG = amount(raw.carbs_g, MAX_GRAMS);
    const fatG = amount(raw.fat_g, MAX_GRAMS);
    if (!name || portion === null || kcal === null || proteinG === null || carbsG === null || fatG === null) return null;
    result.push({ name, portion, kcal, proteinG, carbsG, fatG });
  }
  return result;
}
