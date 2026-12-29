/** `next` is the XP at which the next level starts, null for the last one. */
export type Level = { name: string; from: number; next: number | null };

const LEVELS = [
  ['Rookie', 0],
  ['Grinder', 100],
  ['Pro', 250],
  ['Veteran', 500],
  ['All-Star', 1000],
  ['Legend', 2000],
  ['GOAT', 3500],
  ['Mythic', 5500],
] as const;

export function levelOf(xp: number): Level {
  const i = Math.max(LEVELS.findLastIndex(([, from]) => xp >= from), 0);
  const [name, from] = LEVELS[i];
  return { name, from, next: LEVELS[i + 1]?.[1] ?? null };
}
