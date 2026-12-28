import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExerciseRow } from '@/modules/gym/components/ExerciseRow';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { Exercise } from '@/modules/gym/types';

const mockDemoFor = jest.fn();
jest.mock('@/modules/gym/demos/demo', () => ({ demoFor: (slug: string | null) => mockDemoFor(slug) }));

const exercise: Exercise = { id: '1', userId: null, slug: 'dip', name: 'Dip', equipment: 'bodyweight', kind: 'bodyweight' };
const regions: RegionMap = {
  '1': [
    { region: 'chest', weight: 1 },
    { region: 'triceps', weight: 0.7 },
    { region: 'front_delts', weight: 0.3 },
  ],
};
const position = { first: true, last: true };
const onPress = jest.fn();

beforeEach(() => {
  mockDemoFor.mockReturnValue({ start: 1, peak: 2 });
  onPress.mockClear();
});

test('shows the name and the two most involved muscles', async () => {
  await render(<ExerciseRow exercise={exercise} regions={regions} position={position} onPress={onPress} />);
  expect(screen.getByTestId('exercise-name')).toHaveTextContent('Dip');
  expect(screen.getByText('Chest, Triceps')).toBeTruthy();
  expect(screen.queryByText('No demo')).toBeNull();
  expect(screen.getByRole('button', { name: 'Dip, Chest, Triceps' })).toBeTruthy();
});

test('says No demo in place of the picture', async () => {
  mockDemoFor.mockReturnValue(null);
  await render(<ExerciseRow exercise={exercise} regions={regions} position={position} onPress={onPress} />);
  expect(screen.getByText('No demo')).toBeTruthy();
});

test('shows the equipment while the muscles are not loaded', async () => {
  await render(<ExerciseRow exercise={exercise} regions={undefined} position={position} onPress={onPress} />);
  expect(screen.getByText('bodyweight')).toBeTruthy();
});

test('the whole row is one button', async () => {
  await render(<ExerciseRow exercise={exercise} regions={regions} position={position} onPress={onPress} />);
  await fireEvent.press(screen.getByText('Chest, Triceps'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
