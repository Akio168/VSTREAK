export function validateHeightCm(cm: number | null): string | null {
  if (cm === null || !Number.isFinite(cm) || cm < 50 || cm > 260) return 'Height must be between 50 and 260 cm.';
  return null;
}

export function validateBodyweightKg(kg: number | null): string | null {
  if (kg === null || !Number.isFinite(kg) || kg < 20 || kg > 500) return 'Bodyweight must be between 20 and 500 kg.';
  return null;
}

/** `today` is the user's local date (YYYY-MM-DD). */
export function validateDateOfBirth(text: string, today: string): string | null {
  const trimmed = text.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return 'Enter a date as YYYY-MM-DD.';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return 'Enter a real date.';
  }
  if (year < 1900) return 'Year must be 1900 or later.';
  if (trimmed > today) return 'Date of birth cannot be in the future.';
  return null;
}
