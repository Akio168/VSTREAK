export type WeightUnit = 'kg' | 'lb';

const LB_PER_KG = 2.2046226218;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Converts an entered value to kg, stored to 3 decimals. */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? round3(value) : round3(value / LB_PER_KG);
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG;
}

function oneDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${oneDecimal(fromKg(kg, unit))} ${unit}`;
}

/** A bare number for a text input, in the display unit. */
export function formatInputWeight(kg: number, unit: WeightUnit): string {
  return oneDecimal(fromKg(kg, unit));
}

/** Parses text such as "82.5" or "82,5" in the display unit and returns kg, or null if it is not a plain number. */
export function parseWeightInput(text: string, unit: WeightUnit): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return toKg(Number(cleaned), unit);
}
