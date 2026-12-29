import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useHasWorkoutToday, WorkoutTodayProvider, WorkoutTodayValue, type WorkoutTodaySource } from '@/core/training/workoutToday';

const shown = (finished: boolean | undefined) => <Text>{String(finished)}</Text>;
function Has() {
  return <Text>{useHasWorkoutToday() ? 'supplied' : 'not supplied'}</Text>;
}

test.each([true, false, undefined])('hands over what the source gives: %p', async (finished) => {
  const source: WorkoutTodaySource = ({ children }) => <>{children(finished)}</>;
  await render(
    <WorkoutTodayProvider source={source}>
      <WorkoutTodayValue>{shown}</WorkoutTodayValue>
      <Has />
    </WorkoutTodayProvider>,
  );
  expect(screen.getByText(String(finished))).toBeTruthy();
  expect(screen.getByText('supplied')).toBeTruthy();
});

test('with no supplier, no workout is ever finished', async () => {
  await render(
    <>
      <WorkoutTodayValue>{shown}</WorkoutTodayValue>
      <Has />
    </>,
  );
  expect(screen.getByText('false')).toBeTruthy();
  expect(screen.getByText('not supplied')).toBeTruthy();
});
