import { shortDate, type ChartPoint } from '@/ui/charts/points';

const DAY_MS = 24 * 60 * 60 * 1000;

function period(from: string, to: string): string {
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
  if (days >= 14) return `${Math.round(days / 7)} weeks`;
  return days === 1 ? '1 day' : `${days} days`;
}

export function describeTrend(name: string, points: readonly ChartPoint[], format: (v: number) => string): string {
  if (points.length < 2) return `${name}: not enough data for a trend`;
  const first = points[0];
  const last = points[points.length - 1];
  const from = format(first.value);
  const to = format(last.value);
  const over = period(first.label, last.label);
  if (from === to) return `${name} held at ${to} over ${over}`;
  return `${name} ${last.value > first.value ? 'rose' : 'fell'} from ${from} to ${to} over ${over}`;
}

export function describeBars(name: string, points: readonly ChartPoint[], format: (v: number) => string): string {
  const best = points.reduce<ChartPoint | null>((b, p) => (b === null || p.value > b.value ? p : b), null);
  if (best === null || best.value === 0) return `${name}: nothing to show`;
  const latest = points[points.length - 1];
  return `${name} over ${points.length} weeks: latest week ${format(latest.value)}, highest ${format(best.value)} in the week of ${shortDate(best.label)}`;
}
