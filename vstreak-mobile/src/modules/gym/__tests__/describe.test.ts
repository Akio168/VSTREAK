import { bestNote, bestValue, describePr, lastSessionLine, recordNote, recordValue } from '@/modules/gym/describe';
import type { PrEvent } from '@/modules/gym/pr';
import type { AllTimeRecord } from '@/modules/gym/records';

const base = { setId: 's', exerciseId: 'e', localDate: '2026-12-22' };

test('estimated 1RM PR shows the new value and the gain', () => {
  const ev: PrEvent = { ...base, kind: 'e1rm', reps: 5, weightKg: 105, value: 122.5, previous: 116.6667 };
  expect(describePr(ev, 'kg')).toBe('New estimated 1RM: 122.5 kg (+5.8 kg)');
});

test('rep-max PR with a previous best shows the gain', () => {
  const ev: PrEvent = { ...base, kind: 'rep_max', reps: 5, weightKg: 105, unit: 'kg', value: 105, previous: 100 };
  expect(describePr(ev, 'kg')).toBe('New 5-rep max: 105 kg (+5 kg)');
});

test('rep-max PR with no previous best says first', () => {
  const ev: PrEvent = { ...base, kind: 'rep_max', reps: 8, weightKg: 90, unit: 'kg', value: 90, previous: null };
  expect(describePr(ev, 'kg')).toBe('First at 8 reps: 90 kg');
});

test('bodyweight rep record shows reps', () => {
  const ev: PrEvent = { ...base, kind: 'rep_max', reps: 9, weightKg: 0, unit: 'reps', value: 9, previous: 8 };
  expect(describePr(ev, 'kg')).toBe('New rep record: 9 reps (+1)');
});

test('weights are shown in the display unit', () => {
  const ev: PrEvent = { ...base, kind: 'rep_max', reps: 5, weightKg: 61.235, unit: 'kg', value: 61.235, previous: null };
  expect(describePr(ev, 'lb')).toBe('First at 5 reps: 135 lb');
});

const e1rm: PrEvent = { ...base, kind: 'e1rm', reps: 5, weightKg: 82.5, value: 96, previous: 93.5 };
const repMax: PrEvent = { ...base, kind: 'rep_max', unit: 'kg', reps: 5, weightKg: 82.5, value: 82.5, previous: 80 };
const firstAt: PrEvent = { ...repMax, previous: null };
const reps: PrEvent = { ...base, kind: 'rep_max', unit: 'reps', reps: 11, weightKg: 0, value: 11, previous: 10 };

test.each([
  ['estimated 1RM', e1rm, 'kg', '82.5 kg × 5', 'est. 1RM +2.5 kg'],
  ['estimated 1RM', e1rm, 'lb', '181.9 lb × 5', 'est. 1RM +5.5 lb'],
  ['rep record with weight', repMax, 'kg', '82.5 kg × 5', '+2.5 kg'],
  ['rep record with weight', repMax, 'lb', '181.9 lb × 5', '+5.5 lb'],
  ['first at these reps', firstAt, 'kg', '82.5 kg × 5', 'first at 5 reps'],
  ['first at these reps', firstAt, 'lb', '181.9 lb × 5', 'first at 5 reps'],
  ['first single', { ...firstAt, reps: 1 } as PrEvent, 'kg', '82.5 kg × 1', 'first at 1 rep'],
  ['rep record without weight', reps, 'kg', '11 reps', '+1 rep'],
  ['rep record without weight', reps, 'lb', '11 reps', '+1 rep'],
  ['two more reps', { ...reps, previous: 9 } as PrEvent, 'kg', '11 reps', '+2 reps'],
] as const)('this week, %s (%#)', (_name, event, unit, value, note) => {
  expect(recordValue(event, unit)).toBe(value);
  expect(recordNote(event, unit)).toBe(note);
});

const best = (weightKg: number, count: number, estimate: number | null): AllTimeRecord => ({
  exerciseId: 'e', localDate: '2026-12-22', weightKg, reps: count, e1rm: estimate,
});
const estimated = best(110, 5, 110 * (1 + 5 / 30));

test.each([
  ['with an estimate', estimated, 'kg', '110 kg × 5', 'est. 1RM 128.3 kg'],
  ['with an estimate', estimated, 'lb', '242.5 lb × 5', 'est. 1RM 282.9 lb'],
  ['weight without an estimate', best(40, 15, null), 'kg', '40 kg × 15', null],
  ['weight without an estimate', best(40, 15, null), 'lb', '88.2 lb × 15', null],
  ['no weight', best(0, 11, null), 'kg', '11 reps', null],
  ['no weight', best(0, 11, null), 'lb', '11 reps', null],
  ['one rep without weight', best(0, 1, null), 'kg', '1 rep', null],
] as const)('all-time, %s (%#)', (_name, record, unit, value, note) => {
  expect(bestValue(record, unit)).toBe(value);
  expect(bestNote(record, unit)).toBe(note);
});

const logged = (localDate: string, weightKg: number, reps: number, isWarmup = false, exerciseId = 'e') => ({
  exerciseId, localDate, weightKg, reps, isWarmup,
});

test('the last session shows its day, its working sets and the heaviest one', () => {
  const sets = [
    logged('2026-12-01', 100, 5),
    logged('2026-12-20', 40, 12),
    logged('2026-12-20', 45, 10),
    logged('2026-12-20', 60, 8, true),
    logged('2026-12-21', 90, 3, false, 'other'),
  ];
  expect(lastSessionLine(sets, 'e', '2026-12-21', 'kg')).toBe('Yesterday · 2 sets · 45 kg × 10');
});

test('the last session without weight shows the most reps', () => {
  expect(lastSessionLine([logged('2026-12-21', 0, 8), logged('2026-12-21', 0, 11)], 'e', '2026-12-21', 'kg')).toBe(
    'Today · 2 sets · 11 reps',
  );
});

test('an exercise with only warm-ups has no last session', () => {
  expect(lastSessionLine([logged('2026-12-21', 20, 10, true)], 'e', '2026-12-21', 'kg')).toBeUndefined();
});
