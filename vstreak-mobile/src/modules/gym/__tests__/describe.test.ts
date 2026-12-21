import { describePr } from '@/modules/gym/describe';
import type { PrEvent } from '@/modules/gym/pr';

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
