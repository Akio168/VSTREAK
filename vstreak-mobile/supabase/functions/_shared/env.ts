/** A whole number of 0 or more from the environment, or the fallback. */
export function wholeNumber(env: (name: string) => string | undefined, name: string, fallback: number): number {
  const value = Number(env(name) || fallback);
  return Number.isInteger(value) && value >= 0 ? value : fallback;
}
