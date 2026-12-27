import { fireEvent, render, screen } from '@testing-library/react-native';
import { FlatBody } from '@/ui/body/FlatBody';
import { BODY_SHAPES } from '@/ui/body/paths';
import { MUSCLE_GROUPS, type MuscleLevels } from '@/ui/bodyGroups';
import { palettes } from '@/ui/theme';

const mockScheme = jest.fn();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme() }));
// The real components turn colours and presses into native props; plain hosts keep them readable.
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));

const levels = { ...Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])), chest: 3, biceps: 1 } as MuscleLevels;
const onSelect = jest.fn();
const body = (selected: 'chest' | null = null) => (
  <FlatBody levels={levels} selected={selected} onSelect={onSelect} summary="chest worked hardest" />
);
const shapes = (group: string) => screen.getAllByTestId(`muscle-${group}`);

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.mockReturnValue('light');
});

test.each(MUSCLE_GROUPS)('%s has at least one path', (group) => {
  expect(BODY_SHAPES.some((s) => s.group === group)).toBe(true);
});

test.each(['light', 'dark'] as const)('a level 3 group is filled with heat 3 of the %s palette', async (scheme) => {
  mockScheme.mockReturnValue(scheme);
  await render(body());
  for (const shape of shapes('chest')) expect(shape.props.fill).toBe(palettes[scheme].heat[3]);
  for (const shape of shapes('quads')) expect(shape.props.fill).toBe(palettes[scheme].heat[0]);
});

test('every shape is drawn on both sides of the figure', async () => {
  await render(body());
  const chest = shapes('chest');
  expect(chest).toHaveLength(2);
  expect(chest.map((s) => s.props.transform)).toEqual([undefined, 'translate(100 0) scale(-1 1)']);
});

test('pressing a path selects its group', async () => {
  await render(body());
  await fireEvent.press(shapes('biceps')[1]);
  expect(onSelect).toHaveBeenCalledWith('biceps');
});

test('a selection dims the other groups and outlines the chosen one', async () => {
  await render(body('chest'));
  for (const shape of shapes('chest')) {
    expect(shape.props.opacity).toBe(1);
    expect(shape.props.stroke).toBe(palettes.light.text);
  }
  for (const shape of shapes('biceps')) {
    expect(shape.props.opacity).toBe(0.22);
    expect(shape.props.stroke).toBeUndefined();
  }
  // The head is not a muscle and stays as it is.
  for (const shape of screen.getAllByTestId('body-neutral')) expect(shape.props.opacity).toBe(1);
});

test('without a selection nothing is dimmed or outlined', async () => {
  await render(body());
  for (const group of MUSCLE_GROUPS) {
    for (const shape of shapes(group)) expect([shape.props.opacity, shape.props.stroke]).toEqual([1, undefined]);
  }
});

test('the drawing is read as its summary, and both views are named', async () => {
  await render(body());
  expect(screen.getByLabelText('chest worked hardest')).toBeTruthy();
  expect(screen.getByText('Front')).toBeTruthy();
  expect(screen.getByText('Back')).toBeTruthy();
});
