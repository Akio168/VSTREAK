const KCAL_PER_KG = 30;
const PROTEIN_G_PER_KG = 1.6;

const within = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Rules of thumb for keeping one's weight, not medical advice. */
export function suggestTargets(bodyweightKg: number): { kcalTarget: number; proteinTargetG: number } {
  return {
    kcalTarget: within(roundTo(bodyweightKg * KCAL_PER_KG, 50), 1500, 3500),
    proteinTargetG: within(roundTo(bodyweightKg * PROTEIN_G_PER_KG, 5), 50, 200),
  };
}

const between = (value: number | null, min: number, max: number) =>
  value === null || (Number.isInteger(value) && value >= min && value <= max);

/** Null for a target means that there is none. */
export function validateTargets(kcalTarget: number | null, proteinTargetG: number | null): string | null {
  if (!between(kcalTarget, 800, 10_000)) return 'Daily calories must be between 800 and 10,000.';
  if (!between(proteinTargetG, 10, 500)) return 'Daily protein must be between 10 and 500 g.';
  return null;
}
