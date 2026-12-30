import { createRegistry } from '@/core/modules/registry';
import { GymBurnedToday } from '@/modules/gym/BurnedToday';
import { REPDB_CREDIT } from '@/modules/gym/credits';
import { gymManifest } from '@/modules/gym/manifest';
import { MusclesWidget } from '@/modules/gym/widgets/MusclesWidget';
import { RecordsWidget } from '@/modules/gym/widgets/RecordsWidget';
import { TrainingWidget } from '@/modules/gym/widgets/TrainingWidget';
import { WeekWidget } from '@/modules/gym/widgets/WeekWidget';
import { registry } from '@/modules';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The widgets reach the client through their hooks.
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

test('the gym manifest is valid and has the expected identity', () => {
  expect(gymManifest).toMatchObject({ id: 'gym', title: 'Gym', route: 'gym', icon: 'barbell-outline' });
  expect(() => createRegistry([gymManifest])).not.toThrow();
});

test('the app registry includes the gym tab', () => {
  expect(registry.tabs().map((m) => m.id)).toContain('gym');
});

test('the dashboard shows the gym widgets in the designed order', () => {
  expect(gymManifest.widgets).toEqual([
    { id: 'gym-week', order: 10, title: 'This week', Component: WeekWidget },
    { id: 'gym-muscles', order: 17, title: 'Muscles', Component: MusclesWidget },
    { id: 'gym-training', order: 20, title: 'Training', Component: TrainingWidget },
    { id: 'gym-records', order: 50, title: 'Records', Component: RecordsWidget },
  ]);
});

// Listed with or without bundled images, so a build that has them can never miss the credit.
test('the gym manifest credits the exercise data', () => {
  expect(gymManifest.credits).toContainEqual(REPDB_CREDIT);
});

// CC BY-SA asks for the adaptation chain, the licence and its link.
test('the gym manifest credits the muscle model, its licence and its source', () => {
  expect(gymManifest.credits).toContainEqual({
    text: 'Muscle model: hoik-muscle-model, adapted from Z-Anatomy and BodyParts3D, © The Database Center for Life Science. CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  });
  expect(gymManifest.credits).toContainEqual({
    text: 'Muscle model source',
    url: 'https://github.com/kalibismail/hoik-muscle-model',
  });
});

test('the gym supplies the burned calories of today', () => {
  expect(registry.burnedToday()).toBe(GymBurnedToday);
});
