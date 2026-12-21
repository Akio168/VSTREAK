import { formatDuration } from '@/modules/gym/format';

test.each([
  [0, '0:00'],
  [5_000, '0:05'],
  [65_000, '1:05'],
  [59 * 60_000 + 59_000, '59:59'],
  [3_600_000, '1:00:00'],
  [3_600_000 + 5 * 60_000 + 7_000, '1:05:07'],
  [-5_000, '0:00'],
])('formatDuration(%s)', (ms, expected) => {
  expect(formatDuration(ms)).toBe(expected);
});
