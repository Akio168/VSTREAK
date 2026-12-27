import { headerTitleFont } from '@/ui/headerOptions';

test('Android titles name the family, so the bold face is used', () => {
  expect(headerTitleFont('android')).toEqual({ fontFamily: 'sans-serif', fontWeight: '700' });
});

test('iOS titles are semibold in the system font', () => {
  expect(headerTitleFont('ios')).toEqual({ fontWeight: '600' });
});
