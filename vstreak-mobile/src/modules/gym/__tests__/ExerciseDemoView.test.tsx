import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExerciseDemoView } from '@/modules/gym/components/ExerciseDemoView';

jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]) };
});

const demo = { start: 1, peak: 2 };
let reduce: jest.SpyInstance;
beforeEach(() => {
  reduce = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => reduce.mockRestore());

test('shows both positions and toggles between Pause and Play', async () => {
  await render(<ExerciseDemoView name="Dip" demo={demo} />);
  expect(screen.getByLabelText('Dip, start and peak positions')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Pause')).toBeTruthy());
  await fireEvent.press(screen.getByText('Pause'));
  expect(screen.getByText('Play')).toBeTruthy();
  await fireEvent.press(screen.getByText('Play'));
  expect(screen.getByText('Pause')).toBeTruthy();
});

test('with reduce motion on, nothing loops and a button switches the position', async () => {
  reduce.mockResolvedValue(true);
  await render(<ExerciseDemoView name="Dip" demo={demo} />);
  expect(screen.getByTestId('demo-peak')).toHaveStyle({ opacity: 0 });
  await fireEvent.press(screen.getByText('Show peak'));
  expect(screen.getByTestId('demo-peak')).toHaveStyle({ opacity: 1 });
  expect(screen.getByText('Show start')).toBeTruthy();
  expect(screen.queryByText('Pause')).toBeNull();
});

test('without a demo it says so and has no control', async () => {
  await render(<ExerciseDemoView name="Cable woodchop" demo={null} />);
  expect(screen.getByText('No demo yet')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
