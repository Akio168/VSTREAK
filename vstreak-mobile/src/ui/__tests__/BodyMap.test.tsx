import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform } from 'react-native';
import { BodyMap } from '@/ui/body/BodyMap';
import { MUSCLE_GROUPS, type MuscleGroup, type MuscleLevels } from '@/ui/bodyGroups';

const mockFocused = jest.fn();
const mockBody = jest.fn();
const mockMounted = jest.fn();
const mockUnmounted = jest.fn();
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused() }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));
jest.mock('@/ui/body/Body3D', () => {
  const { useEffect } = require('react');
  const { Text } = require('react-native');
  return {
    Body3D: (props: { selected: string | null }) => {
      mockBody(props);
      useEffect(() => {
        mockMounted();
        return mockUnmounted;
      }, []);
      return <Text>3D selected: {props.selected ?? 'none'}</Text>;
    },
  };
});

const levels = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as MuscleLevels;
function Map() {
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  return <BodyMap levels={levels} selected={selected} onSelect={setSelected} summary="summary" />;
}

type Callbacks = { onLoading: () => void; onReady: () => void; onFail: (e: unknown) => void };
const callbacks = (): Callbacks => mockBody.mock.calls.at(-1)![0];
const flat = () => screen.queryByLabelText('summary');
const threeD = () => screen.queryByText(/^3D selected/, { includeHiddenElements: true });

const os = Platform.OS;
let warn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockFocused.mockReturnValue(true);
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  Platform.OS = os;
  warn.mockRestore();
});

test('shows the flat map until the 3D body is ready, then only the 3D body', async () => {
  await render(<Map />);
  expect(flat()).toBeTruthy();
  expect(threeD()).toBeTruthy();
  // Not read out while it is still covered.
  expect(screen.queryByText(/^3D selected/)).toBeNull();

  await act(() => callbacks().onReady());
  expect(flat()).toBeNull();
  expect(screen.getByText('3D selected: none')).toBeTruthy();
});

test('keeps the flat map for good after a failure', async () => {
  const view = await render(<Map />);
  await act(() => callbacks().onFail(new Error('no WebGL2')));
  expect(flat()).toBeTruthy();
  expect(threeD()).toBeNull();
  mockFocused.mockReturnValue(false);
  await view.rerender(<Map />);
  mockFocused.mockReturnValue(true);
  await view.rerender(<Map />);
  expect(threeD()).toBeNull();
  expect(flat()).toBeTruthy();
});

test('falls back when the 3D body throws while rendering', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  mockBody.mockImplementation(() => {
    throw new Error('no native view');
  });
  await render(<Map />);
  expect(flat()).toBeTruthy();
  expect(threeD()).toBeNull();
  mockBody.mockReset();
  error.mockRestore();
});

test('a selection made on the flat map is still there on the 3D body', async () => {
  await render(<Map />);
  await fireEvent.press(screen.getAllByTestId('muscle-chest')[0]);
  await act(() => callbacks().onReady());
  expect(screen.getByText('3D selected: chest')).toBeTruthy();
});

test('shows the flat map again while a new context is being set up', async () => {
  await render(<Map />);
  await act(() => callbacks().onReady());
  await act(() => callbacks().onLoading());
  expect(flat()).toBeTruthy();
});

test('takes the 3D body down when the screen is left, and starts over on return', async () => {
  const view = await render(<Map />);
  await act(() => callbacks().onReady());
  mockFocused.mockReturnValue(false);
  await view.rerender(<Map />);
  expect(mockUnmounted).toHaveBeenCalledTimes(1);
  expect(flat()).toBeTruthy();
  mockFocused.mockReturnValue(true);
  await view.rerender(<Map />);
  expect(mockMounted).toHaveBeenCalledTimes(2);
  // Flat again until the new one reports.
  expect(flat()).toBeTruthy();
});

test('uses only the flat map on the web', async () => {
  Platform.OS = 'web';
  await render(<Map />);
  expect(flat()).toBeTruthy();
  expect(threeD()).toBeNull();
});

// Its accessibility props change when the body is ready. A flattened view would move the 3D view on Android,
// which destroys the graphics context and starts an endless rebuild.
test('keeps the 3D body in a view that is never flattened away', async () => {
  await render(<Map />);
  const frame = () => screen.getByTestId('body-3d-frame', { includeHiddenElements: true });
  expect(frame().props.collapsable).toBe(false);
  await act(() => callbacks().onReady());
  expect(frame().props.collapsable).toBe(false);
});
