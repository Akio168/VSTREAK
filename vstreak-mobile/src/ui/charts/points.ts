export type ChartPoint = {
  /** Orders and spaces the points of a line chart (usually a timestamp in ms). */
  x: number;
  value: number;
  /** The point's date, YYYY-MM-DD. */
  label: string;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDate(localDate: string): string {
  const [, month, day] = localDate.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

/** Indexes of the highest and lowest points to label; null when the first or last point already shows that value. */
export function extremes(points: readonly ChartPoint[]): { high: number | null; low: number | null } {
  if (points.length === 0) return { high: null, low: null };
  const values = points.map((p) => p.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const ends = [values[0], values[values.length - 1]];
  return {
    high: ends.includes(max) ? null : values.indexOf(max),
    low: ends.includes(min) ? null : values.indexOf(min),
  };
}

/** Pixel positions: x proportional to `point.x`, y inverted and fitted to the value range. */
export function scalePoints(
  points: readonly ChartPoint[],
  width: number,
  height: number,
  pad: number,
): { x: number; y: number }[] {
  const xs = points.map((p) => p.x);
  const values = points.map((p) => p.value);
  const minX = Math.min(...xs);
  const spanX = Math.max(...xs) - minX;
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  return points.map((p) => ({
    x: spanX === 0 ? width / 2 : pad + ((p.x - minX) / spanX) * (width - 2 * pad),
    y: span === 0 ? height / 2 : height - pad - ((p.value - min) / span) * (height - 2 * pad),
  }));
}

/** A column with rounded top corners and a square baseline. */
export function barPath(x: number, baseline: number, width: number, height: number): string {
  const r = Math.min(4, width / 2, height);
  const top = baseline - height;
  return `M${x} ${baseline} V${top + r} Q${x} ${top} ${x + r} ${top} H${x + width - r} Q${x + width} ${top} ${x + width} ${top + r} V${baseline} Z`;
}

/** The top of a scale that starts at zero: the next 1, 2, 2.5 or 5 times a power of ten. */
export function niceCeiling(max: number): number {
  if (max <= 0) return 0;
  const power = 10 ** Math.floor(Math.log10(max));
  // 2.5 of one is not a whole amount, so it is skipped there.
  const steps = power === 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  return steps.find((step) => step * power >= max)! * power;
}
