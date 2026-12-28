import { headerTitleWeight } from '@/ui/headerOptions';

test('header titles are semibold on iOS, and 700 on Android where 600 looks regular', () => {
  expect(headerTitleWeight('ios')).toBe('600');
  expect(headerTitleWeight('android')).toBe('700');
});
