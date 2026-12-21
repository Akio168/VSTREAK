jest.mock('@/core/supabase/client', () => ({ supabase: {} }));

import { needsTimezoneSync } from '@/core/profile/profile';

test('syncs when the profile still has the UTC default and the device differs', () => {
  expect(needsTimezoneSync('UTC', 'Asia/Tokyo')).toBe(true);
});

test('does not sync when the profile already has a zone', () => {
  expect(needsTimezoneSync('Europe/London', 'Asia/Tokyo')).toBe(false);
});

test('does not sync when the device is also UTC', () => {
  expect(needsTimezoneSync('UTC', 'UTC')).toBe(false);
});

test('does not sync to an invalid device zone', () => {
  expect(needsTimezoneSync('UTC', 'Not/AZone')).toBe(false);
});
