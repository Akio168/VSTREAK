import { headerOptions } from '@/ui/headerOptions';
import { fonts, palettes } from '@/ui/theme';

test('the native header is set in the app font', () => {
  const options = headerOptions(palettes.light);
  expect(options.headerTitleStyle.fontFamily).toBe(fonts.semibold);
  expect(options.headerBackTitleStyle.fontFamily).toBe(fonts.regular);
});
