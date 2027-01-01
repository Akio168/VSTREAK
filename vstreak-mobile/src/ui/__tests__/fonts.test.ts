import fs from 'node:fs';
import path from 'node:path';
import { renderHook } from '@testing-library/react-native';
import { fonts, theme } from '@/ui/theme';
import { useAppFonts } from '@/ui/useAppFonts';

let mockFonts: [boolean, Error | null] = [false, null];
const mockUseFonts = jest.fn((_map: Record<string, unknown>) => mockFonts);
jest.mock('expo-font', () => ({ useFonts: (map: Record<string, unknown>) => mockUseFonts(map) }));

test('loads every family the theme names', async () => {
  await renderHook(() => useAppFonts());
  expect(Object.keys(mockUseFonts.mock.calls[0][0])).toEqual(Object.values(fonts));
});

test.each([
  ['still loading', [false, null], false],
  ['loaded', [true, null], true],
  ['failed', [false, new Error('no')], true],
] as const)('%s: ready is %s', async (_, state, ready) => {
  mockFonts = [...state];
  const { result } = await renderHook(() => useAppFonts());
  expect(result.current).toBe(ready);
});

test('every type style names its family', () => {
  for (const style of Object.values(theme.font)) expect(Object.values(fonts)).toContain(style.fontFamily);
});

// Each family holds one weight, so a weight asked for on top of it is faked or lost on Android.
test('no style sets a weight', () => {
  const src = path.resolve(__dirname, '../..');
  const weighted = (fs.readdirSync(src, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('__tests__'))
    .filter((file) => /fontWeight: (?!'normal')/.test(fs.readFileSync(path.join(src, file), 'utf8')));
  expect(weighted).toEqual([]);
});
