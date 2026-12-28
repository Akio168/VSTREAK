import { grouped } from '@/ui/format';

test.each([
  [0, '0'],
  [999, '999'],
  [1000, '1,000'],
  [1240, '1,240'],
  [1000000, '1,000,000'],
])('groups %s as %s', (value, text) => {
  expect(grouped(value)).toBe(text);
});
