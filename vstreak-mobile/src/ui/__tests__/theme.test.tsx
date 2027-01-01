import { renderHook } from '@testing-library/react-native';
import { boldWeight, createStyles, palettes, useTheme } from '@/ui/theme';

const mockScheme = jest.fn();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme() }));

test.each([
  ['light', 'light'],
  ['dark', 'dark'],
  [null, 'dark'],
])('system appearance %s gives the %s theme', async (system, expected) => {
  mockScheme.mockReturnValue(system);
  const { result } = await renderHook(() => useTheme());
  expect(result.current.scheme).toBe(expected);
});

test('createStyles follows the appearance', async () => {
  const useStyles = createStyles(({ colors }) => ({ box: { backgroundColor: colors.card } }));
  mockScheme.mockReturnValue('light');
  const { result, rerender } = await renderHook(() => useStyles());
  expect(result.current.box.backgroundColor).toBe(palettes.light.card);
  mockScheme.mockReturnValue('dark');
  await rerender({});
  expect(result.current.box.backgroundColor).toBe(palettes.dark.card);
});

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test.each(['light', 'dark'] as const)('%s text colours reach 4.5:1 on every surface they sit on', (scheme) => {
  const c = palettes[scheme];
  for (const surface of [c.background, c.card, c.fill]) {
    for (const text of [c.text, c.textMuted, c.danger]) expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  }
  for (const surface of [c.background, c.card]) expect(contrast(c.tint, surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.onTint, c.tintFill)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(c.demoText, c.demoBackground)).toBeGreaterThanOrEqual(4.5);
});

test.each(['light', 'dark'] as const)('%s data colours reach 3:1 as marks on every surface', (scheme) => {
  const c = palettes[scheme];
  for (const surface of [c.background, c.card, c.fill]) {
    for (const mark of [c.calories, c.protein, c.muscle, c.money, c.streak]) expect(contrast(mark, surface)).toBeGreaterThanOrEqual(3);
  }
});

// Some Android system fonts (seen on Xiaomi HyperOS) draw weight 700 with the regular face.
test.each([
  ['ios', '700'],
  ['android', '600'],
])('bold text on %s uses weight %s', (os, weight) => {
  expect(boldWeight(os)).toBe(weight);
});
