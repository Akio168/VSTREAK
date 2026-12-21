import { fireEvent, render, screen } from '@testing-library/react-native';
import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { WorkoutBanner } from '@/modules/gym/components/WorkoutBanner';
import type { GymSession } from '@/modules/gym/types';

const mockNow = jest.fn();
jest.mock('@/modules/gym/hooks/useNow', () => ({ useNow: () => mockNow() }));

const session: GymSession = {
  id: 'w1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: null,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
};

beforeEach(() => mockNow.mockReturnValue(new Date('2026-12-21T11:05:07.000Z')));

test('the card shows the elapsed time and its two actions', async () => {
  const onLogSet = jest.fn();
  const onFinish = jest.fn();
  await render(<ActiveWorkoutCard session={session} onLogSet={onLogSet} onFinish={onFinish} />);
  expect(screen.getByText('Workout in progress')).toBeTruthy();
  expect(screen.getByTestId('workout-timer').props.children).toBe('1:05:07');
  await fireEvent.press(screen.getByText('Log a set'));
  await fireEvent.press(screen.getByText('Finish workout'));
  expect(onLogSet).toHaveBeenCalledTimes(1);
  expect(onFinish).toHaveBeenCalledTimes(1);
});

test('the banner is a single line with the elapsed time', async () => {
  await render(<WorkoutBanner session={session} />);
  expect(screen.getByText('Workout in progress · 1:05:07')).toBeTruthy();
});
